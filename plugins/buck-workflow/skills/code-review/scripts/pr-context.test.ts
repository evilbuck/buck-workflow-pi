import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve(import.meta.dirname, "pr-context.ts");
const SUBMIT = resolve(import.meta.dirname, "submit-review.ts");
const OWNER = "octo";
const REPO = "hello";

/** Stub `gh` so capture resolves a pinned PR without network access. */
const GH_STUB = `#!/usr/bin/env bun
import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const pr = JSON.parse(process.env.STUB_PR_JSON ?? "{}");
if (args[0] === "auth") process.exit(0);
if (args[0] === "repo") {
  console.log(JSON.stringify({ nameWithOwner: process.env.STUB_OWNER + "/" + process.env.STUB_REPO }));
  process.exit(0);
}
if (args[0] === "pr" && args[1] === "view") {
  console.log(JSON.stringify(pr));
  process.exit(0);
}
if (args[0] === "api") {
  const payload = JSON.parse(readFileSync(args[args.indexOf("--input") + 1], "utf8"));
  writeFileSync(process.env.STUB_REVIEW_LOG, JSON.stringify({ args, payload }));
  console.log(JSON.stringify({ id: 1, html_url: pr.url + "#pullrequestreview-1", state: "COMMENTED", event: null, body: "" }));
  process.exit(0);
}
process.exit(1);
`;

type Fixture = {
  root: string;
  origin: string;
  work: string;
  bin: string;
  config: string;
  xdg: string;
};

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
  files: { path: string; additions: number; deletions: number }[];
};

type CaptureSummary = {
  pr_number: number;
  head_sha: string;
  base_sha: string;
  merge_base_sha?: string;
  worktree: string;
  context_path: string;
  diff_path: string;
  retained: {
    kind: string;
    subject_id: string;
    context_logical_name: string;
    diff_logical_name: string;
    base_sha: string;
    head_sha: string;
    context_revision: string;
    diff_revision: string;
    context_sha256: string;
    diff_sha256: string;
    receipt_run?: string;
    reused_existing: boolean;
    diff_matches_pinned: boolean;
  };
};

type RestoreSummary = {
  base_sha: string;
  head_sha: string;
  context_sha256: string;
  diff_sha256: string;
  restored_from: string;
  context_path: string;
  diff_path: string;
  context_revision: string;
  pin_id: string;
};

type ListSummary = {
  listed_from: string;
  pins: { pin_id: string; base_sha: string; head_sha: string; context_revision: string; diff_revision: string }[];
};

type CliResult = { status: number; stdout: string; stderr: string };

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
}

function fixture(adapter: "sqlite" | "repo-files" | "external-files"): Fixture {
  const root = mkdtempSync(join(tmpdir(), "pr-context-"));
  roots.push(root);
  const origin = join(root, "origin.git");
  const work = join(root, "work");
  const bin = join(root, "bin");
  const xdg = join(root, "xdg");
  mkdirSync(bin, { recursive: true });
  mkdirSync(xdg, { recursive: true });

  git(root, "init", "--bare", "-q", origin);
  git(root, "clone", "-q", origin, work);
  git(work, "config", "user.email", "test@example.com");
  git(work, "config", "user.name", "test");
  writeFileSync(join(work, "a.txt"), "base\n");
  git(work, "add", "-A");
  git(work, "commit", "-qm", "base");
  git(work, "branch", "-M", "main");
  git(origin, "fetch", "-q", work, "main:main");
  git(work, "checkout", "-qb", "feature");
  // A text patch can contain non-UTF-8 bytes; decoding it would lose evidence.
  writeFileSync(join(work, "b.txt"), Buffer.from("feature \xff\n", "latin1"));
  git(work, "add", "-A");
  git(work, "commit", "-qm", "feature");
  git(origin, "fetch", "-q", work, "feature:feature");
  git(work, "config", `url.${origin}.insteadOf`, `https://github.com/${OWNER}/${REPO}.git`);

  const ghStub = join(bin, "gh");
  writeFileSync(ghStub, GH_STUB);
  chmodSync(ghStub, 0o755);

  const config = join(root, "config.yaml");
  const storage = adapter === "sqlite"
    ? `  adapter: sqlite\n  database: ${join(root, "state.sqlite")}\n`
    : adapter === "external-files" ? `  adapter: external-files\n  root: ${join(root, "external")}\n`
    : "  adapter: repo-files\n";
  writeFileSync(config, `version: 1\nstorage:\n${storage}`);
  return { root, origin, work, bin, config, xdg };
}

function prView(head: string, base: string): PrView {
  return {
    number: 42, title: "pinned review", state: "OPEN", url: "https://github.com/octo/hello/pull/42",
    isDraft: false, isCrossRepository: false, headRefName: "feature", headRefOid: head,
    headRepositoryOwner: { login: OWNER }, headRepository: { name: REPO },
    baseRefName: "main", baseRefOid: base,
    additions: 1, deletions: 0, changedFiles: 1, files: [{ path: "b.txt", additions: 1, deletions: 0 }],
  };
}

function envFor(fx: Fixture, view: PrView, overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: `${fx.bin}:${process.env.PATH ?? ""}`,
    XDG_CONFIG_HOME: fx.xdg,
    BUCK_WORKFLOW_CONFIG: fx.config,
    STUB_OWNER: OWNER,
    GIT_ALLOW_PROTOCOL: "file",
    STUB_REPO: REPO,
    STUB_PR_JSON: JSON.stringify(view),
    STUB_REVIEW_LOG: reviewLog(fx),
    ...overrides,
  };
}

function runCli(fx: Fixture, args: string[], view: PrView, overrides: NodeJS.ProcessEnv = {}): CliResult {
  const result = spawnSync("bun", [SCRIPT, ...args], { cwd: fx.work, env: envFor(fx, view, overrides), encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function capture(fx: Fixture, view: PrView, overrides: NodeJS.ProcessEnv = {}): CliResult {
  return runCli(fx, [`${OWNER}/${REPO}#42`], view, overrides);
}

function captureSummary(fx: Fixture, view: PrView): CaptureSummary {
  const result = capture(fx, view);
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as CaptureSummary;
}

function restoreSummary(fx: Fixture, args: string[], view: PrView): RestoreSummary {
  const result = runCli(fx, ["--restore", ...args], view);
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as RestoreSummary;
}

function headSha(fx: Fixture): string {
  return git(fx.work, "rev-parse", "feature").trim();
}

function baseSha(fx: Fixture): string {
  return git(fx.work, "rev-parse", "main").trim();
}


function pinnedWorktree(fx: Fixture, view: PrView): string {
  return join(fx.work, ".worktrees", "octo", "hello", "pr-42", `${view.baseRefOid}..${view.headRefOid}`);
}

function removeExports(fx: Fixture): void {
  rmSync(join(fx.work, ".worktrees"), { recursive: true, force: true });
  git(fx.work, "worktree", "prune");
}

function pinName(view: PrView, file: string, prefix = ""): string {
  return `pull/octo/hello/pr-42/${prefix}${view.baseRefOid}..${view.headRefOid}/${file}`;
}

type HistoricalPin = { worktree: string; context: Buffer; diff: Buffer };

function preparedLegacyPin(fx: Fixture, view: PrView, overrides: Record<string, unknown> = {}): HistoricalPin {
  const worktree = join(fx.work, ".worktrees", "pr-42");
  const old = { owner: OWNER, repo: REPO, head_sha: view.headRefOid, base_sha: view.baseRefOid,
    pr: { number: 42, url: view.url }, changed_files_detail: view.files, worktree, ...overrides };
  const diff = execFileSync("git", ["diff", `${view.baseRefOid}..${view.headRefOid}`], { cwd: fx.work });
  return { worktree, context: Buffer.from(JSON.stringify(old)), diff };
}

function seedHistoricalPin(fx: Fixture, view: PrView, contextBytes: Buffer, diff: Buffer, trustedCapture = false, prefix = "") {
  const scopeModule = resolve(import.meta.dirname, "../../_shared/scripts/workflow-state.ts");
  const storeModule = resolve(import.meta.dirname, "../../_shared/storage/consumers.ts");
  const identityModule = resolve(import.meta.dirname, "../../_shared/storage/identity.ts");
  const fixtureRows = [[pinName(view, "pr-context.json", prefix), contextBytes.toString("base64")], [pinName(view, "pr.diff", prefix), diff.toString("base64")]];
  const seed = spawnSync("bun", ["-e", `
    import { resolveConsumerContext, withBoundStore } from ${JSON.stringify(scopeModule)};
    import { commitConsumerBatch, consumerKey } from ${JSON.stringify(storeModule)};
    import { createRunId } from ${JSON.stringify(identityModule)};
    const cwd = process.cwd();
    const context = await resolveConsumerContext(cwd);
    const rows = ${JSON.stringify(fixtureRows)};
    const linked = ${trustedCapture};
    await withBoundStore(cwd, context, async (store) => {
      const runId = createRunId();
      await commitConsumerBatch(store, context, rows.map(([logicalName, text], index) => ({
        kind: "audit", subjectId: "code-review-pr", logicalName, bytes: Buffer.from(text, "base64"),
        author: linked ? "buck-code-review" : "legacy-fixture", source: "pr-context", expectedRevision: null,
        links: linked ? [consumerKey(context, "audit", "code-review-pr", rows[1 - index][0])] : [],
      })), { attemptId: runId, runId, status: "attempted", kind: "rows" });
    });`], { cwd: fx.work, env: envFor(fx, view), encoding: "utf8" });
  expect(seed.status, seed.stderr).toBe(0);
}

function expectExactRestore(restored: RestoreSummary, pin: HistoricalPin): void {
  expect(readFileSync(restored.context_path)).toEqual(pin.context);
  expect(readFileSync(restored.diff_path)).toEqual(pin.diff);
}

function reviewLog(fx: Fixture): string {
  return join(fx.root, "review-api-called");
}

function submit(fx: Fixture, view: PrView, worktree: string): CliResult {
  writeFileSync(join(worktree, "findings.json"), "[]");
  const r = spawnSync("bun", [SUBMIT, "--worktree", worktree], { cwd: fx.work, env: envFor(fx, view), encoding: "utf8" });
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function expectSubmissionDenied(fx: Fixture, view: PrView, worktree: string, message: string): void {
  const denied = submit(fx, view, worktree);
  expect(denied.status).toBe(1);
  expect(denied.stderr).toContain(message);
  expect(existsSync(join(worktree, ".review-body.json"))).toBe(false);
  expect(existsSync(reviewLog(fx))).toBe(false);
}

function independentBase(fx: Fixture, view: PrView): string {
  return git(fx.work, "commit-tree", `${view.headRefOid}^{tree}`, "-p", view.baseRefOid, "-m", "independent base tip").trim();
}

function expectSamePairRestores(fx: Fixture, view: PrView, old: RestoreSummary, captured: CaptureSummary, legacy: HistoricalPin): void {
  const pr = "octo/hello#42";
  const pair = `${view.baseRefOid}..${view.headRefOid}`;
  const listed = runCli(fx, ["--list", pr], view);
  expect(listed.status, listed.stderr).toBe(0);
  expect((JSON.parse(listed.stdout) as ListSummary).pins).toMatchObject([
    { pin_id: pair, context_revision: old.context_revision },
    { pin_id: `v3-${pair}`, context_revision: captured.retained.context_revision },
  ]);
  const out = join(fx.root, "ambiguous");
  const ambiguous = runCli(fx, ["--restore", pr, "--head-sha", view.headRefOid, "--out", out], view);
  expect(ambiguous.status).toBe(1);
  expect(ambiguous.stderr).toContain("--pin");
  expect(existsSync(out)).toBe(false);
  const historical = restoreSummary(fx, [pr, "--pin", pair], view);
  const current = restoreSummary(fx, [pr, "--pin", `v3-${pair}`], view);
  expectExactRestore(historical, legacy);
  expect(historical.context_revision).toBe(old.context_revision);
  expect(current.context_revision).toBe(captured.retained.context_revision);
  expect(current.context_path).not.toBe(historical.context_path);
  expect(readFileSync(current.context_path)).toEqual(readFileSync(captured.context_path));
  expect(readFileSync(current.diff_path)).toEqual(readFileSync(captured.diff_path));
}

function expectReviewPosted(fx: Fixture, view: PrView, worktree: string): void {
  const submitted = submit(fx, view, worktree);
  expect(submitted.status, submitted.stderr).toBe(0);
  expect(JSON.parse(submitted.stdout)).toMatchObject({ review_id: 1, review_url: `${view.url}#pullrequestreview-1` });
  expect(JSON.parse(readFileSync(reviewLog(fx), "utf8"))).toMatchObject({
    args: ["api", "--hostname", "github.com", "repos/octo/hello/pulls/42/reviews", "--method", "POST", "--input", join(worktree, ".review-body.json")],
    payload: { commit_id: view.headRefOid, comments: [] },
  });
  expect(existsSync(join(worktree, ".review-body.json"))).toBe(false);
}

function materializeHistoricalCapture(fx: Fixture, view: PrView, version: 2 | 3, linked: boolean): HistoricalPin {
  const worktree = version === 3 ? pinnedWorktree(fx, view) : join(fx.work, ".worktrees", "pr-42");
  const pin = preparedLegacyPin(fx, view, { worktree, pin_version: version,
    ...(version === 3 ? { merge_base_sha: view.baseRefOid } : {}) });
  seedHistoricalPin(fx, view, pin.context, pin.diff, linked);
  const ref = version === 3 ? "refs/remotes/_pr/octo/hello/42/head" : "refs/remotes/_pr/42/head";
  git(fx.work, "update-ref", ref, view.headRefOid);
  git(fx.work, "worktree", "add", "-q", "--detach", worktree, view.headRefOid);
  writeFileSync(join(worktree, "pr-context.json"), pin.context);
  writeFileSync(join(worktree, "pr.diff"), pin.diff);
  return { ...pin, worktree };
}

const adapters = ["sqlite", "repo-files", "external-files"] as const;

describe("pr-context repository identity", () => {
  it("uses separate checkout, refs, and retained pins for two repositories' PR #42", () => {
    const fx = fixture("repo-files");
    const base = baseSha(fx);
    const first = captureSummary(fx, prView(headSha(fx), base));
    const other = join(fx.root, "other.git");
    git(fx.root, "init", "--bare", "-q", other);
    git(other, "fetch", "-q", fx.work, "main:feature", "main:main");
    git(fx.work, "config", `url.${other}.insteadOf`, "https://github.com/elsewhere/widgets.git");
    const view = { ...prView(base, base), url: "https://github.com/elsewhere/widgets/pull/42",
      headRepositoryOwner: { login: "elsewhere" }, headRepository: { name: "widgets" },
      additions: 0, changedFiles: 0, files: [] };
    const result = runCli(fx, ["https://github.com/elsewhere/widgets/pull/42"], view);
    expect(result.status, result.stderr).toBe(0);
    const second = JSON.parse(result.stdout) as CaptureSummary;
    expect(second.worktree).not.toBe(first.worktree);
    expect(git(second.worktree, "rev-parse", "HEAD").trim()).toBe(base);
    expect(git(first.worktree, "rev-parse", "HEAD").trim()).toBe(first.head_sha);
    expect(git(fx.work, "for-each-ref", "--format=%(refname)", "refs/remotes/_pr").trim().split("\n"))
      .toEqual(["refs/remotes/_pr/elsewhere/widgets/42/head", "refs/remotes/_pr/octo/hello/42/head"]);
    expect(second.retained.context_logical_name).toContain("pull/elsewhere/widgets/pr-42/");
    const restored = restoreSummary(fx, ["elsewhere/widgets#42"], view);
    expect(restored.diff_path).not.toBe(first.diff_path);
    expect(readFileSync(restored.diff_path, "utf8")).toBe("");
    expect(readFileSync(first.diff_path, "utf8")).toContain("b.txt");
  });

  it("refuses metadata from another repository or PR and a fetched head that disagrees with the pin", () => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    for (const url of ["https://github.com/elsewhere/hello/pull/42", "https://github.com/octo/hello/pull/43"]) {
      const mismatched = capture(fx, { ...view, url });
      expect(mismatched.status).toBe(1);
      expect(mismatched.stderr).toContain("PR identity does not match");
      expect(git(fx.work, "for-each-ref", "refs/remotes/_pr")).toBe("");
    }
    const shifted = capture(fx, { ...view, headRefOid: view.baseRefOid });
    expect(shifted.status).toBe(1);
    expect(shifted.stderr).toContain("fetched head does not match");
    expect(existsSync(join(fx.work, ".worktrees"))).toBe(false);
  });

  it("refuses to recapture tracked edits in an existing pinned source", () => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const first = captureSummary(fx, view);
    writeFileSync(join(first.worktree, "b.txt"), "different source\n");
    const dirty = capture(fx, view);
    expect(dirty.status).toBe(1);
    expect(dirty.stderr).toContain("has tracked changes");
    expect(readFileSync(join(first.worktree, "b.txt"), "utf8")).toBe("different source\n");
    git(first.worktree, "checkout", "-q", "--detach", "--force", view.baseRefOid);
    const stale = capture(fx, view);
    expect(stale.status).toBe(1);
    expect(stale.stderr).toContain("worktree HEAD does not match");
    expect(git(first.worktree, "rev-parse", "HEAD").trim()).toBe(view.baseRefOid);
  });

  it("verifies a legacy pin against exact local objects and restores the retained bytes", () => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const pin = preparedLegacyPin(fx, view);
    seedHistoricalPin(fx, view, pin.context, pin.diff);
    const restored = restoreSummary(fx, ["octo/hello#42"], view);
    expectExactRestore(restored, pin);
    expect(existsSync(pin.worktree)).toBe(false);
    expect(restored).toMatchObject({ source_verification: "legacy-local-diff" });
    expect(restored).not.toHaveProperty("merge_base_sha");
  });

  it.each([
    { fault: "wrong identity", expected: "retained PR context does not match" },
    { fault: "wrong diff", expected: "legacy retained diff does not match" },
  ])("rejects $fault in an unversioned pin before writing any export", ({ fault, expected }) => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const pin = preparedLegacyPin(fx, view, fault === "wrong identity"
      ? { pr: { number: 42, url: "https://github.com/other/hello/pull/42" } } : {});
    seedHistoricalPin(fx, view, pin.context, fault === "wrong diff" ? Buffer.from("not from the pinned objects") : pin.diff);
    const out = join(fx.root, "rejected-legacy");
    const restored = runCli(fx, ["--restore", "octo/hello#42", "--out", out], view);
    expect(restored.status).toBe(1);
    expect(restored.stderr).toContain(expected);
    expect(existsSync(out)).toBe(false);
  });

  it.each([
    { fault: "wrong identity", expected: "retained PR context does not match" },
    { fault: "wrong diff", expected: "retained diff does not match the captured SHA pair" },
  ])("refuses a current capture over a version-qualified pin with $fault", ({ fault, expected }) => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const pin = preparedLegacyPin(fx, view, {
      pr: { number: 42, url: fault === "wrong identity" ? "https://github.com/other/hello/pull/42" : view.url },
      pin_version: 3, merge_base_sha: view.baseRefOid,
    });
    const diff = fault === "wrong diff" ? Buffer.from("not from the pinned objects") : pin.diff;
    seedHistoricalPin(fx, view, pin.context, diff, true, "v3-");
    const again = capture(fx, view);
    expect(again.status).toBe(1);
    expect(again.stderr).toContain(expected);
    expect(existsSync(join(pinnedWorktree(fx, view), "pr-context.json"))).toBe(false);
  });

  it.each(["commit", "blob"])("restores legacy evidence without lazily fetching a missing %s", (missing) => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    if (missing === "commit") {
      view.baseRefOid = git(fx.work, "commit-tree", `${view.baseRefOid}^{tree}`, "-m", "disconnected comparison tip").trim();
    }
    const pin = preparedLegacyPin(fx, view);
    seedHistoricalPin(fx, view, pin.context, pin.diff);
    const missingOid = missing === "commit" ? view.baseRefOid : git(fx.work, "rev-parse", `${view.headRefOid}:b.txt`).trim();
    const missingPath = join(fx.work, ".git", "objects", missingOid.slice(0, 2), missingOid.slice(2));
    git(fx.work, "config", "remote.origin.promisor", "true");
    rmSync(missingPath);
    const out = join(fx.root, "restored-legacy");
    const restored = restoreSummary(fx, ["octo/hello#42", "--out", out], view);
    expectExactRestore(restored, pin);
    expect(existsSync(pin.worktree)).toBe(false);
    expect(restored).toMatchObject({ source_verification: "legacy-objects-missing", posting_eligible: false });
    expect(existsSync(missingPath)).toBe(false);
    expectSubmissionDenied(fx, view, out, "evidence only");
  });

  it.each(["same diff", "different diff"])("retains version 2 and version 3 at one SHA pair: %s", mode => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    if (mode === "different diff") view.baseRefOid = independentBase(fx, view);
    const pin = preparedLegacyPin(fx, view, { pin_version: 2 });
    seedHistoricalPin(fx, view, pin.context, pin.diff);
    const old = restoreSummary(fx, ["octo/hello#42"], view);
    expectExactRestore(old, pin);
    expect(existsSync(pin.worktree)).toBe(false);
    expect(old).toMatchObject({ source_verification: "not-checked" });
    expect(old).not.toHaveProperty("merge_base_sha");
    const captured = captureSummary(fx, view);
    expect(captured.retained.reused_existing).toBe(false);
    expect(captured.retained.context_revision).not.toBe(old.context_revision);
    expect(readFileSync(captured.diff_path).equals(pin.diff)).toBe(mode === "same diff");
    expectSamePairRestores(fx, view, old, captured, pin);
  });

  it("pins the common ancestor for a diverged PR and restores without re-diffing", () => {
    const fx = fixture("repo-files");
    const fork = baseSha(fx);
    git(fx.work, "checkout", "-q", "main");
    writeFileSync(join(fx.work, "a.txt"), "base-side prefix\nbase\n");
    git(fx.work, "commit", "-qam", "advance base independently");
    git(fx.work, "checkout", "-q", "feature");
    writeFileSync(join(fx.work, "a.txt"), "feature-side replacement\n");
    git(fx.work, "commit", "-qam", "replace one line from the fork");
    git(fx.origin, "fetch", "-q", fx.work, "feature:feature");
    const view = prView(headSha(fx), baseSha(fx));
    view.files.push({ path: "a.txt", additions: 1, deletions: 1 });
    const captured = captureSummary(fx, view);
    const context = readFileSync(captured.context_path);
    const diff = readFileSync(captured.diff_path);
    expect(captured).toMatchObject({ base_sha: view.baseRefOid, head_sha: view.headRefOid, merge_base_sha: fork });
    expect(JSON.parse(context.toString())).toMatchObject({ base_sha: view.baseRefOid, head_sha: view.headRefOid, merge_base_sha: fork });
    expect(diff.toString()).toContain("diff --git a/b.txt b/b.txt");
    expect(diff.toString()).toContain("@@ -1 +1 @@\n-base\n+feature-side replacement\n");
    expect(diff.toString()).not.toContain("base-side prefix");

    removeExports(fx);
    const realGit = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
    const guard = join(fx.bin, "git");
    const sentinel = join(fx.root, "restore-used-source-git");
    writeFileSync(guard, `#!/bin/sh\nfor arg; do\n  case "$arg" in diff|merge-base|fetch) touch ${JSON.stringify(sentinel)}; exit 97;; esac\ndone\nexec ${JSON.stringify(realGit)} "$@"\n`);
    chmodSync(guard, 0o755);
    const restored = restoreSummary(fx, ["octo/hello#42"], view);
    expect(restored).toMatchObject({ merge_base_sha: fork });
    expect(readFileSync(restored.context_path)).toEqual(context);
    expect(readFileSync(restored.diff_path)).toEqual(diff);
    expect(existsSync(sentinel)).toBe(false);
  });
});

describe("submit-review live capture boundary, with offline forge stub", () => {
  it("posts through the original live capture to the selected GitHub PR", () => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    expectReviewPosted(fx, view, captureSummary(fx, view).worktree);
  });

  it.each([2, 3] as const)("keeps linked historical v%i captures postable but their restores evidence-only", version => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const pin = materializeHistoricalCapture(fx, view, version, true);
    const out = join(fx.root, "historical-evidence");
    const restored = restoreSummary(fx, ["octo/hello#42", "--out", out], view);
    expectExactRestore(restored, pin);
    expectSubmissionDenied(fx, view, out, "evidence only");
    expectReviewPosted(fx, view, pin.worktree);
  });

  it("rejects restore exports on another Git worktree even with the same HEAD and a claimed live flag", () => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const capture = captureSummary(fx, view);
    const out = join(fx.root, "other-linked-worktree");
    git(fx.work, "worktree", "add", "-q", "--detach", out, view.headRefOid);
    const restored = restoreSummary(fx, ["octo/hello#42", "--out", out], view);
    expect(readFileSync(restored.context_path)).toEqual(readFileSync(capture.context_path));
    expectSubmissionDenied(fx, view, out, "evidence only");
    const data = JSON.parse(readFileSync(restored.context_path, "utf8"));
    writeFileSync(restored.context_path, JSON.stringify({ ...data, worktree: out, posting_eligible: true }));
    expectSubmissionDenied(fx, view, out, "evidence only");
  });

  it("refuses a restore into the live worktree or its symlink alias", () => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const capture = captureSummary(fx, view);
    const alias = join(fx.root, "worktree-alias");
    symlinkSync(capture.worktree, alias);
    for (const path of [capture.worktree, alias]) {
      const restore = runCli(fx, ["--restore", "octo/hello#42", "--out", path], view);
      expect(restore.status).toBe(1);
      expect(restore.stderr).toContain("output separate from the live capture worktree");
    }
  });

  it("rejects unlinked retained evidence even in a canonical Git worktree with the exact diff", () => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const pin = materializeHistoricalCapture(fx, view, 3, false);
    expectSubmissionDenied(fx, view, pin.worktree, "do not match linked retained capture evidence");
  });

  it("rejects a standalone clone substituted at a still-registered capture path", () => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const captured = captureSummary(fx, view);
    const context = readFileSync(captured.context_path);
    const diff = readFileSync(captured.diff_path);
    rmSync(captured.worktree, { recursive: true, force: true });
    git(fx.work, "clone", "-q", "-b", "feature", fx.origin, captured.worktree);
    expect(git(fx.work, "worktree", "list", "--porcelain")).toContain(`worktree ${captured.worktree}`);
    writeFileSync(captured.context_path, context);
    writeFileSync(captured.diff_path, diff);
    expectSubmissionDenied(fx, view, captured.worktree, "original Git-linked capture worktree");
  });

  it.each([
    { field: "HEAD", change: (_fx: Fixture, view: PrView, s: CaptureSummary) => git(s.worktree, "checkout", "-q", "--detach", view.baseRefOid), error: "head SHA drifted" },
    { field: "fetched ref", change: (fx: Fixture, view: PrView) => git(fx.work, "update-ref", "refs/remotes/_pr/octo/hello/42/head", view.baseRefOid), error: "head SHA drifted" },
    { field: "diff", change: (_fx: Fixture, _view: PrView, s: CaptureSummary) => writeFileSync(s.diff_path, "different diff"), error: "diff does not match" },
    { field: "context", change: (_fx: Fixture, _view: PrView, s: CaptureSummary) => writeFileSync(s.context_path, readFileSync(s.context_path, "utf8") + "\n"), error: "do not match linked retained capture evidence" },
    { field: "merge base", change: (_fx: Fixture, view: PrView, s: CaptureSummary) => {
      const data = JSON.parse(readFileSync(s.context_path, "utf8"));
      writeFileSync(s.context_path, JSON.stringify({ ...data, merge_base_sha: view.headRefOid }));
    }, error: "merge base SHA drifted" },
  ])("rejects $field drift before payload or GitHub invocation", ({ change, error }) => {
    const fx = fixture("repo-files");
    const view = prView(headSha(fx), baseSha(fx));
    const capture = captureSummary(fx, view);
    change(fx, view, capture);
    expectSubmissionDenied(fx, view, capture.worktree, error);
  });
});

describe("pr-context pinned evidence retention", () => {
  for (const adapter of adapters) {
    describe(adapter, () => {
      let fx: Fixture;
      let view: PrView;

      beforeEach(() => {
        fx = fixture(adapter);
        view = prView(headSha(fx), baseSha(fx));
      });

      it("retains the pinned metadata and exact diff bytes on the configured service", () => {
        const summary = captureSummary(fx, view);
        expect(summary.pr_number).toBe(42);
        expect(summary.head_sha).toBe(view.headRefOid);
        expect(summary.base_sha).toBe(view.baseRefOid);
        expect(summary.retained.kind).toBe("audit");
        expect(summary.retained.subject_id).toBe("code-review-pr");
        expect(summary.retained.reused_existing).toBe(false);
        expect(summary.retained.receipt_run).toMatch(/^run-/);
        expect(summary.retained.context_logical_name).toBe(pinName(view, "pr-context.json", "v3-"));
        expect(summary.retained.diff_logical_name).toBe(pinName(view, "pr.diff", "v3-"));

        // Existing CLI output contract is preserved for current consumers.
        expect(summary.context_path).toBe(join(pinnedWorktree(fx, view), "pr-context.json"));
        expect(summary.diff_path).toBe(join(pinnedWorktree(fx, view), "pr.diff"));
        const exported = JSON.parse(readFileSync(summary.context_path, "utf8")) as { head_sha: string; base_sha: string; pr: { number: number } };
        expect(exported.head_sha).toBe(view.headRefOid);
        expect(exported.base_sha).toBe(view.baseRefOid);
        expect(exported.pr.number).toBe(42);
        expect(summary.worktree).toBe(pinnedWorktree(fx, view));

        // The exported diff equals the pinned `git diff base..head` bytes.
        const pinnedDiff = execFileSync("git", ["diff", `${view.baseRefOid}..${view.headRefOid}`], {
          cwd: summary.worktree, encoding: "buffer",
        });
        expect(readFileSync(summary.diff_path).toString("hex")).toBe(pinnedDiff.toString("hex"));
      });

      it("restores the exact pinned bytes after the local exports are removed", () => {
        const captured = captureSummary(fx, view);
        const exportedContext = readFileSync(captured.context_path);
        const exportedDiff = readFileSync(captured.diff_path);

        removeExports(fx);
        expect(existsSync(captured.context_path)).toBe(false);

        const out = join(fx.root, "restored");
        const restored = restoreSummary(fx, [`${OWNER}/${REPO}#42`, "--out", out], view);
        expect(restored.head_sha).toBe(view.headRefOid);
        expect(restored.base_sha).toBe(view.baseRefOid);
        expect(restored.restored_from).toBe("configured-adapter");
        expect(restored.context_sha256).toBe(captured.retained.context_sha256);
        expect(restored.diff_sha256).toBe(captured.retained.diff_sha256);
        expect(restored.context_path).toBe(join(out, "pr-context.json"));
        expect(restored.diff_path).toBe(join(out, "pr.diff"));
        expect(readFileSync(join(out, "pr.diff"))).toEqual(exportedDiff);
        expect(readFileSync(join(out, "pr-context.json"))).toEqual(exportedContext);
      });

      it("restores the pinned SHA pair, not what the checkout resolved to this run", () => {
        const captured = captureSummary(fx, view);
        // The checkout moves on; the pinned identity must not.
        writeFileSync(join(fx.work, "d.txt"), "unrelated\n");
        git(fx.work, "add", "-A");
        git(fx.work, "commit", "-qm", "unrelated");
        expect(headSha(fx)).not.toBe(view.headRefOid);

        removeExports(fx);
        const restored = restoreSummary(fx, [`${OWNER}/${REPO}#42`, "--out", join(fx.root, "pinned")], view);
        expect(restored.head_sha).toBe(view.headRefOid);
        expect(restored.base_sha).toBe(view.baseRefOid);
        expect(restored.context_revision).toBe(captured.retained.context_revision);
        const context = JSON.parse(readFileSync(restored.context_path, "utf8")) as { head_sha: string; base_sha: string };
        expect(context.head_sha).toBe(view.headRefOid);
        expect(context.base_sha).toBe(view.baseRefOid);
        expect(restored.diff_sha256).toBe(captured.retained.diff_sha256);
      });

      it("keeps the original pinned snapshot when the PR is revised", () => {
        const first = prView(headSha(fx), baseSha(fx));
        const firstDiff = readFileSync(captureSummary(fx, first).diff_path);

        writeFileSync(join(fx.work, "c.txt"), "revised\n");
        git(fx.work, "add", "-A");
        git(fx.work, "commit", "-qm", "revised");
        git(fx.origin, "fetch", "-q", fx.work, "feature:feature");
        const second = prView(headSha(fx), baseSha(fx));
        expect(second.headRefOid).not.toBe(first.headRefOid);
        const secondDiff = readFileSync(captureSummary(fx, second).diff_path);
        expect(secondDiff.toString("hex")).not.toBe(firstDiff.toString("hex"));

        removeExports(fx);
        const listed = runCli(fx, ["--list", `${OWNER}/${REPO}#42`], second);
        expect(listed.status, listed.stderr).toBe(0);
        const inventory = JSON.parse(listed.stdout) as ListSummary;
        expect(inventory.listed_from).toBe("configured-adapter");
        expect(inventory.pins.map((pin) => pin.head_sha).sort()).toEqual([first.headRefOid, second.headRefOid].sort());
        expect(inventory.pins.every((pin) => pin.context_revision && pin.diff_revision)).toBe(true);

        const restoredFirst = restoreSummary(
          fx, [`${OWNER}/${REPO}#42`, "--head-sha", first.headRefOid, "--out", join(fx.root, "old-pin")], second,
        );
        expect(restoredFirst.head_sha).toBe(first.headRefOid);
        expect(readFileSync(join(fx.root, "old-pin", "pr.diff"))).toEqual(firstDiff);
      });

      it("does not select a base SHA as though it were the requested head", () => {
        captureSummary(fx, view);
        const out = join(fx.root, "wrong-head");
        const result = runCli(fx, ["--restore", `${OWNER}/${REPO}#42`, "--head-sha", view.baseRefOid, "--out", out], view);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain("no retained pinned evidence");
        expect(existsSync(join(out, "pr-context.json"))).toBe(false);
      });

      it("refuses an ambiguous restore instead of silently picking a revision", () => {
        captureSummary(fx, prView(headSha(fx), baseSha(fx)));
        writeFileSync(join(fx.work, "c.txt"), "revised\n");
        git(fx.work, "add", "-A");
        git(fx.work, "commit", "-qm", "revised");
        git(fx.origin, "fetch", "-q", fx.work, "feature:feature");
        const revised = prView(headSha(fx), baseSha(fx));
        captureSummary(fx, revised);

        const out = join(fx.root, "ambiguous");
        const ambiguous = runCli(fx, ["--restore", `${OWNER}/${REPO}#42`, "--out", out], revised);
        expect(ambiguous.status).toBe(1);
        expect(ambiguous.stderr).toContain("--head-sha");
        expect(existsSync(join(out, "pr-context.json"))).toBe(false);
      });

      it("keeps retained evidence private to its own worktree run", () => {
        captureSummary(fx, view);
        // A second checkout of the same remote gets its own worktree/run identity.
        const other = fixture(adapter);
        git(other.work, "remote", "set-url", "origin", fx.origin);
        git(other.work, "fetch", "-q", "origin");
        const denied = runCli(
          { ...other, config: fx.config, xdg: fx.xdg },
          ["--restore", `${OWNER}/${REPO}#42`, "--out", join(other.root, "stolen")],
          view,
        );
        expect(denied.status).toBe(1);
        expect(denied.stderr).toContain("no retained pinned evidence");
        expect(existsSync(join(other.root, "stolen", "pr.diff"))).toBe(false);
      });

      it("does not fall back to local files when the configured service is unavailable", () => {
        captureSummary(fx, view);
        removeExports(fx);
        const broken = join(fx.root, "broken-config.yaml");
        writeFileSync(broken, "storage:\n  adapter: sqlite\n  database: [\n");

        const out = join(fx.root, "outage");
        const restoreOutage = runCli(fx, ["--restore", `${OWNER}/${REPO}#42`, "--out", out], view, { BUCK_WORKFLOW_CONFIG: broken });
        expect(restoreOutage.status).toBe(1);
        expect(restoreOutage.stderr).toContain("configured service failed");
        expect(existsSync(join(out, "pr-context.json"))).toBe(false);
        expect(existsSync(join(out, "pr.diff"))).toBe(false);

        const listOutage = runCli(fx, ["--list", `${OWNER}/${REPO}#42`], view, { BUCK_WORKFLOW_CONFIG: broken });
        expect(listOutage.status).toBe(1);
        expect(listOutage.stdout).not.toContain("pull/octo/hello/pr-42");

        const captureOutage = capture(fx, view, { BUCK_WORKFLOW_CONFIG: broken });
        expect(captureOutage.status).toBe(1);
        expect(captureOutage.stderr).toContain("retaining pinned evidence on the configured service failed");
        expect(existsSync(join(pinnedWorktree(fx, view), "pr-context.json"))).toBe(false);
      });

      it("re-capturing the same pinned SHAs keeps the first retained snapshot", () => {
        const first = captureSummary(fx, view);
        expect(first.retained.reused_existing).toBe(false);
        const firstContext = readFileSync(first.context_path);
        const firstDiff = readFileSync(first.diff_path);

        const again = captureSummary(fx, { ...view, title: "Mutable title changed after pinning" });
        expect(again.retained.reused_existing).toBe(true);
        expect(again.retained.diff_matches_pinned).toBe(true);
        expect(again.retained.context_revision).toBe(first.retained.context_revision);
        expect(again.retained.diff_revision).toBe(first.retained.diff_revision);
        expect(readFileSync(again.context_path)).toEqual(firstContext);
        expect(readFileSync(again.diff_path)).toEqual(firstDiff);
      });

      it("restores without invoking gh, proving no mutable input is refetched", () => {
        captureSummary(fx, view);
        removeExports(fx);
        // Any `gh` call now fails loudly and leaves a sentinel behind.
        const ghSentinel = join(fx.root, "gh-was-called");
        const brokenBin = join(fx.root, "broken-bin");
        mkdirSync(brokenBin, { recursive: true });
        const ghPath = join(brokenBin, "gh");
        writeFileSync(ghPath, `#!/usr/bin/env bash\ntouch "${ghSentinel}"\nexit 97\n`);
        chmodSync(ghPath, 0o755);

        const systemPath = (process.env.PATH ?? "").split(":").filter((entry) => entry !== fx.bin).join(":");
        const withoutGh = runCli(fx, ["--restore", `${OWNER}/${REPO}#42`], view, { PATH: `${brokenBin}:${systemPath}` });
        expect(withoutGh.status, withoutGh.stderr).toBe(0);
        expect(existsSync(ghSentinel)).toBe(false);
        const summary = JSON.parse(withoutGh.stdout) as RestoreSummary;
        expect(summary.restored_from).toBe("configured-adapter");
        expect(summary.head_sha).toBe(view.headRefOid);
        expect(existsSync(summary.diff_path)).toBe(true);
        expect(existsSync(summary.context_path)).toBe(true);
      });
    });
  }
});