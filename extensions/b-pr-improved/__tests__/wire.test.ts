import { describe, it, expect, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { wire } from "../index.js";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

vi.mock("../../omp-models.js", () => ({
  runOmpModelSession: async () => "Fixture PR body",
}));

// Minimal mock: only the ExtensionAPI surface the command touches (registerCommand).
function createMockApi(): { api: ExtensionAPI; commands: Map<string, Record<string, unknown>> } {
  const commands = new Map<string, Record<string, unknown>>();
  const api = {
    on: vi.fn(),
    registerCommand: vi.fn((name: string, opts: Record<string, unknown>) => {
      commands.set(name, opts);
    }),
    registerTool: vi.fn(),
  } as unknown as ExtensionAPI;
  return { api, commands };
}

describe("b-pr wire", () => {
  it("registers the b-pr command with a handler and description", () => {
    const { api, commands } = createMockApi();
    wire(api);
    expect(commands.has("b-pr")).toBe(true);
    const cmd = commands.get("b-pr") as { handler: Function; description?: string };
    expect(typeof cmd.handler).toBe("function");
    expect(cmd.description).toBeTruthy();
  });

  it("completes the known flags", () => {
    const { api, commands } = createMockApi();
    wire(api);
    const cmd = commands.get("b-pr") as { getArgumentCompletions: (p: string) => Array<{ value: string }> };
    const completions = cmd.getArgumentCompletions("--");
    expect(completions.some((c) => c.value === "--draft")).toBe(true);
    expect(completions.some((c) => c.value === "--base")).toBe(true);
    expect(completions.some((c) => c.value === "--model")).toBe(true);
  });

  it("parseArgs-style behaviour: handler is async and accepts an args string", async () => {
    const { api, commands } = createMockApi();
    wire(api);
    const cmd = commands.get("b-pr") as { handler: (args: string, ctx: unknown) => Promise<void> };
    // Invocation requires a real repo + gh + (for AI steps) a live model; covered by
    // the skill smoke tests. Here we only assert the handler shape is invokable.
    expect(cmd.handler.length).toBeLessThanOrEqual(2);
  });
});

// Build a throwaway git repo with a commit on `main` and a checked-out feature branch.
function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "bpr-imp-"));
  const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
  const g = (a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf-8", env, stdio: ["pipe", "pipe", "pipe"] });
  g(["init", "-q", "-b", "main"]);
  execFileSync("git", ["config", "user.email", "t@t"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "t"], { cwd: dir });
  writeFileSync(join(dir, "README.md"), "# test\n");
  g(["add", "-A"]);
  g(["commit", "-qm", "init"]);
  g(["checkout", "-q", "-b", "feature/x"]);
  return dir;
}

describe("b-pr deterministic plumbing", () => {
  it("cache-miss path shells out to preflight and reports candidates (no model/gh)", async () => {
    const dir = makeRepo();
    try {
      const { api, commands } = createMockApi();
      wire(api);
      const cmd = commands.get("b-pr");
      if (!cmd || typeof cmd.handler !== "function") throw new Error("b-pr not registered");
      const handler = cmd.handler as (args: string, ctx: unknown) => Promise<void>;
      const calls: Array<[string, string]> = [];
      await handler("--draft --dry-run --no-cache --model offline/probe --push", {
        cwd: dir, ui: { notify: (m: string, l: string) => calls.push([m, l]) },
      });
      expect(calls.some(([m]) => m.includes(
        "/b-pr --base <branch> --no-cache --dry-run --draft --model offline/probe --push",
      ))).toBe(true);
      expect(calls.some(([m]) => m.includes("main"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("pr-preflight dirty-tree rebase", () => {
  // Resolve the skill script the same way the extension does (repo-relative from this test file).
  const PREFLIGHT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "skills", "b-pr", "scripts", "pr-preflight.ts");

  function runPreflight(dir: string, args: string[]): { code: number; json: Record<string, unknown> | null; stderr: string } {
    try {
      const stdout = execFileSync("bun", [PREFLIGHT, ...args], {
        cwd: dir,
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "pipe"],
      });
      return { code: 0, json: JSON.parse(stdout) as Record<string, unknown>, stderr: "" };
    } catch (e: unknown) {
      const err = e as Error & { status?: number; stdout?: string; stderr?: string };
      const stdout = err.stdout?.toString() ?? "";
      let json: Record<string, unknown> | null = null;
      try {
        json = stdout.trim() ? (JSON.parse(stdout) as Record<string, unknown>) : null;
      } catch {
        json = null;
      }
      return { code: typeof err.status === "number" ? err.status : 1, json, stderr: err.stderr?.toString() ?? "" };
    }
  }

  it("rebases with unstaged tracked changes via --autostash and restores them", () => {
    const fixture = makePublicationFixture();
    const { dir, g } = fixture;
    try {
      // Feature commit first.
      writeFileSync(join(dir, "feature.txt"), "feature\n");
      g("add", "feature.txt");
      g("commit", "-qm", "feature");
      advanceBase(g, "origin");

      // Dirty tracked file — this used to make plain `git rebase` refuse and exit 1.
      writeFileSync(join(dir, "README.md"), "# test\nWIP local edit\n");

      const result = runPreflight(dir, ["--base", "main"]);
      expect(result.code).toBe(0);
      expect(result.json).not.toBeNull();
      expect(result.json!.rebased).toBe(true);
      expect(result.json!.behind_count).toBe(0);
      expect(result.json!.chosen_base).toBe("main");

      // WIP must survive the autostash round-trip.
      const readme = readFileSync(join(dir, "README.md"), "utf-8");
      expect(readme).toContain("WIP local edit");
      // Feature tip should now sit on top of the advanced main (throws if not ancestor).
      expect(() => g("merge-base", "--is-ancestor", "main", "HEAD")).not.toThrow();
    } finally {
      fixture.cleanup();
    }
  });

  it("die() emits JSON on stdout so orchestrators can surface the message", () => {
    const dir = mkdtempSync(join(tmpdir(), "bpr-notgit-"));
    try {
      const result = runPreflight(dir, ["--base", "main"]);
      expect(result.code).toBe(1);
      expect(result.json).not.toBeNull();
      expect(String(result.json!.error)).toMatch(/git /);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

async function invoke(dir: string, args: string): Promise<string> {
  const { api, commands } = createMockApi();
  wire(api);
  const handler = commands.get("b-pr")!.handler as (args: string, ctx: unknown) => Promise<void>;
  const messages: string[] = [];
  await handler(args, { cwd: dir, ui: { notify: (m: string) => messages.push(m) } });
  return messages.join("\n");
}

type Git = (...args: string[]) => string;
const SECRET = "https://user:synthetic-token@fixture.invalid";

interface PublicationFixture {
  dir: string;
  root: string;
  g: Git;
  log(name: string): string;
  cleanup(): void;
}

function advanceBase(g: Git, remote: string): void {
  g("checkout", "-q", "main");
  g("commit", "--allow-empty", "-qm", "base advance");
  g("push", "-q", remote, "main");
  g("checkout", "-q", "feature/x");
}

function installGitStub(root: string): void {
  const realGit = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
  writeFileSync(join(root, "git"), String.raw`#!/bin/sh
if [ "$1 $2" = "remote get-url" ]; then
  for remote do :; done
  case "$remote" in
    origin)
      case " $* " in
        *" --push "*) "$BPR_REAL_GIT" config --get-all fixture.push-url; exit $?;;
        *) echo https://github.com/fixture/repo.git;;
      esac;;
    upstream|duplicate) echo https://github.com/upstream/project.git;;
    wrong) echo https://github.com/fixture/wrong.git;;
    *) exit 1;;
  esac
  exit
fi
if [ "$1" = fetch ]; then
  printf '%s\n' "$*" >> "$BPR_ROOT/fetch.log"
  if [ "$BPR_STATE" = fetch-error ]; then echo "$BPR_SECRET" >&2; exit 1; fi
  if [ "$6" = https://github.com/upstream/project.git ]; then
    exec "$BPR_REAL_GIT" "$1" "$2" "$3" "$4" "$5" "$BPR_ROOT/upstream" "$7"
  fi
fi
if [ "$1" = ls-remote ] && [ "$BPR_STATE" = transport-error ]; then echo "$BPR_SECRET" >&2; exit 1; fi
if [ "$3" = push ]; then printf '%s\n' "$@" >> "$BPR_ROOT/push.log"; fi
exec "$BPR_REAL_GIT" "$@"
`, { mode: 0o755 });
  vi.stubEnv("BPR_REAL_GIT", realGit);
}

function installGhStub(root: string): void {
  writeFileSync(join(root, "gh"), String.raw`#!/bin/sh
if [ "$1 $2" = "pr create" ]; then
  printf '%s\n' "$@" > "$BPR_ROOT/create.log"
  if [ "$BPR_STATE" = gh-error ]; then echo "$BPR_SECRET"; echo "$BPR_SECRET" >&2; exit 1; fi
  case "$4" in
    github.com/fixture/repo|github.com/upstream/project) echo "https://$4/pull/1"; exit;;
  esac
fi
if [ "$1 $2 $3" != "api --hostname github.com" ]; then exit 1; fi
printf '%s\n' "$4" >> "$BPR_ROOT/api.log"
case "$4" in
  repos/fixture/repo)
    if [ "$BPR_STATE" = repo-missing ]; then echo "$BPR_SECRET" >&2; exit 1; fi
    echo '{"full_name":"fixture/repo","fork":true,"parent":{"full_name":"upstream/project"},"source":{"full_name":"upstream/project"}}'
    ;;
  graphql)
    [ "$#" = 12 ] && shift 7 || exit 1
    [ "$1 $3" = "owner=fixture name=repo" ] || exit 1
    for value do :; done
    [ "$value" = "ref=refs/heads/feature/x" ] || exit 1
    case "$BPR_STATE" in
      unavailable) echo "$BPR_SECRET" >&2; echo "$BPR_SECRET"; exit 1;;
      api-invalid) echo '{"data":{"repository":{"nameWithOwner":"fixture/repo"}}}'; exit;;
      api-missing|transport-disagrees) sha=;;
      api-mismatch) sha=$("$BPR_REAL_GIT" --git-dir="$BPR_ROOT/origin" rev-parse refs/heads/main);;
      *) sha=$("$BPR_REAL_GIT" --git-dir="$BPR_ROOT/origin" rev-parse --verify refs/heads/feature/x 2>/dev/null);;
    esac
    if [ -n "$sha" ]; then result=$(printf '{"target":{"oid":"%s"}}' "$sha"); else result=null; fi
    printf '{"data":{"repository":{"nameWithOwner":"fixture/repo","ref":%s}}}\n' "$result"
    ;;
  *) exit 1;;
esac
`, { mode: 0o755 });
}

function makePublicationFixture(): PublicationFixture {
  const dir = makeRepo();
  const root = mkdtempSync(join(tmpdir(), "bpr-fixture-"));
  const g: Git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: "pipe" }).trim();
  g("init", "-q", "--bare", join(root, "origin"));
  g("remote", "add", "origin", join(root, "origin"));
  g("push", "-q", "origin", "main");
  g("config", "fixture.push-url", "https://github.com/fixture/repo.git");
  for (const name of ["api", "create", "fetch", "push"]) writeFileSync(join(root, `${name}.log`), "");
  installGitStub(root);
  installGhStub(root);
  vi.stubEnv("PATH", `${root}:${process.env.PATH}`);
  vi.stubEnv("GH_REPO", "");
  vi.stubEnv("BPR_ROOT", root);
  vi.stubEnv("BPR_STATE", "");
  vi.stubEnv("BPR_SECRET", SECRET);
  return {
    dir, root, g, log: (name: string) => readFileSync(join(root, `${name}.log`), "utf8").trim(),
    cleanup: () => {
      vi.unstubAllEnvs();
      rmSync(dir, { recursive: true, force: true });
      rmSync(root, { recursive: true, force: true });
    },
  };
}

function configureFork(g: Git, root: string, addRemote: boolean): void {
  const upstream = join(root, "upstream");
  g("init", "-q", "--bare", upstream);
  advanceBase(g, upstream);
  if (addRemote) g("remote", "add", "upstream", upstream);
}

function configureBaseFixture(state: string, { g, root }: PublicationFixture): void {
  switch (state) {
    case "fork-env":
    case "fork-env-only":
    case "ambiguous-base":
      configureFork(g, root, state !== "fork-env-only");
      vi.stubEnv("GH_REPO", "upstream/project");
      if (state === "ambiguous-base") g("remote", "add", "duplicate", join(root, "upstream"));
      g("rebase", "main");
      break;
    case "fork-default":
      configureFork(g, root, true);
      g("config", "remote.upstream.gh-resolved", "base");
      g("rebase", "main");
      break;
    case "wrong-fork":
      configureFork(g, root, true);
      vi.stubEnv("GH_REPO", "fixture/wrong");
      break;
    case "target-mismatch": vi.stubEnv("GH_REPO", "not-github.invalid/owner/repo"); break;
    case "gh-default-mismatch": g("config", "remote.unknown.gh-resolved", "base"); break;
  }
}

function prepareState(state: string, fixture: PublicationFixture): void {
  const { g } = fixture;
  configureBaseFixture(state, fixture);
  g("commit", "--allow-empty", "-qm", "feature-one");
  if (!["missing", "push-mismatch", "push-multiple", "push-ssh", "push-error"].includes(state)) {
    g("push", "-q", "origin", "feature/x");
  }
  if (["ahead", "transport-error"].includes(state)) g("commit", "--allow-empty", "-qm", "feature-two");
  if (state === "diverged") g("commit", "--amend", "--allow-empty", "-qm", "divergent");
  if (state === "rebased") advanceBase(g, "origin");
}

function configurePushFailure(state: string, { g, dir }: PublicationFixture): void {
  switch (state) {
    case "push-mismatch": g("config", "fixture.push-url", "https://github.com/fixture/wrong.git"); break;
    case "push-multiple": g("config", "--add", "fixture.push-url", "https://github.com/fixture/repo"); break;
    case "push-ssh":
      g("config", "fixture.push-url", "git@github.com:fixture/repo.git");
      g("config", "core.sshCommand", "fixture-override");
      break;
    case "push-error":
      writeFileSync(join(dir, ".git/hooks/pre-push"), '#!/bin/sh\necho "$BPR_SECRET" >&2\nexit 1\n', { mode: 0o755 });
      break;
  }
}

function gitState(g: Git, dir: string): unknown[] {
  const file = (name: string) => {
    try { return readFileSync(join(dir, ".git", name)); }
    catch { return undefined; }
  };
  return [g("show-ref"), ...["HEAD", "FETCH_HEAD", "index", "config", "b-pr-base"].map(file)];
}

describe("b-pr publication boundary", () => {
  it.each([
    ["missing", "", "does not exist"],
    ["ahead", "", "different commit than local HEAD"],
    ["published", "", ""],
    ["published", "--draft", ""],
    ["missing", "--push", ""],
    ["ahead", "--push", ""],
    ["diverged", "--push", "refusing to overwrite"],
    ["rebased", "--push", ""],
    ["unavailable", "", "GitHub API"],
    ["api-missing", "", "does not exist"],
    ["api-mismatch", "", "different commit than local HEAD"],
    ["api-invalid", "--push", "GitHub API"],
    ["transport-disagrees", "--push", "disagree on the branch tip"],
    ["transport-error", "--push", "refusing to push"],
    ["push-error", "--push", "git push failed"],
    ["gh-error", "", "gh pr create failed"],
    ["fetch-error", "", "git fetch failed"],
  ] as const)("%s with flags %j (error: %s)", async (state, flags, failure) => {
    const fixture = makePublicationFixture();
    const { dir, g, log } = fixture;
    try {
      prepareState(state, fixture);
      configurePushFailure(state, fixture);
      const before = g("ls-remote", "origin", "refs/heads/feature/x");
      vi.stubEnv("BPR_STATE", state);
      const message = await invoke(dir, `--base main ${flags}`);
      vi.stubEnv("BPR_STATE", "");
      const after = g("ls-remote", "origin", "refs/heads/feature/x");
      const creates = !failure || state === "gh-error";
      expect(log("create") !== "").toBe(creates);
      if (creates) expectCreate(log("create"), "fixture/repo", "feature/x", flags === "--draft");
      if (failure) expect(message).toContain(failure);
      expect(message).not.toContain(SECRET);
      expect(after).toBe(failure ? before : `${g("rev-parse", "HEAD")}\trefs/heads/feature/x`);
      expectPush(log("push"), flags, state, failure, before, g("rev-parse", "HEAD"));
    } finally {
      fixture.cleanup();
    }
  });

  it.each(["fork-env", "fork-default", "fork-env-only"])("uses the verified upstream base and origin head (%s)", async (state) => {
    const fixture = makePublicationFixture();
    const { dir, g, log } = fixture;
    try {
      prepareState(state, fixture);
      const before = g("rev-parse", "HEAD");
      await invoke(dir, "--base main");
      expectCreate(log("create"), "upstream/project", "fixture:feature/x", false);
      expect(log("fetch")).toContain(state === "fork-env-only" ? "https://github.com/upstream/project.git" : " upstream ");
      expect(log("api").split("\n")).toEqual(["repos/fixture/repo", "graphql", "graphql"]);
      expect(log("push")).toBe("");
      expect(g("rev-parse", "HEAD")).toBe(before);
      expect(g("rev-parse", "main")).not.toBe(g("ls-remote", "origin", "refs/heads/main").split("\t")[0]);
    } finally {
      fixture.cleanup();
    }
  });

  it.each([
    ["target-mismatch", "", "GH_REPO must name"],
    ["gh-default-mismatch", "", "configured gh base remote is unknown"],
    ["wrong-fork", "", "fork parent or source"],
    ["ambiguous-base", "", "multiple Git remotes"],
    ["repo-missing", "", "origin repository through the GitHub API"],
    ["push-mismatch", "--push", "origin push transport"],
    ["push-multiple", "--push", "origin push transport"],
    ["push-ssh", "--push", "origin push transport"],
  ] as const)("refuses %s before mutating Git", async (state, flags, failure) => {
    const fixture = makePublicationFixture();
    const { dir, g, log } = fixture;
    try {
      prepareState(state, fixture);
      configurePushFailure(state, fixture);
      vi.stubEnv("BPR_STATE", state);
      const before = gitState(g, dir);
      const message = await invoke(dir, `--base main ${flags}`);
      expect(message).toContain(failure);
      expect(message).not.toContain(SECRET);
      expect(gitState(g, dir)).toEqual(before);
      for (const operation of ["fetch", "push", "create"]) expect(log(operation)).toBe("");
    } finally {
      fixture.cleanup();
    }
  });
});

it("refuses an unsupported configured code host before fetch, push, or PR create", async () => {
  const fixture = makePublicationFixture();
  const { dir, g, log } = fixture;
  try {
    prepareState("missing", fixture);
    mkdirSync(join(dir, ".buck"));
    writeFileSync(join(dir, ".buck/config.json"), '{"code_host":"gitlab"}');
    const before = gitState(g, dir);
    const message = await invoke(dir, "--base main --push");
    expect(message).toContain("code_host: gitlab");
    expect(gitState(g, dir)).toEqual(before);
    for (const operation of ["api", "fetch", "push", "create"]) expect(log(operation)).toBe("");
  } finally {
    fixture.cleanup();
  }
});

it.each(["published", "missing"])("portable create verifies the head without publishing it (%s)", (state) => {
  const fixture = makePublicationFixture();
  const { dir, root, g, log } = fixture;
  try {
    prepareState(state, fixture);
    mkdirSync(join(dir, ".buck"));
    writeFileSync(join(dir, ".buck/config.json"), '{"code_host":"gitlab"}');
    writeFileSync(join(dir, ".buck/config.local.json"), '{"code_host":"github"}');
    const body = join(root, "description.md");
    writeFileSync(body, "Fixture PR body");
    const before = gitState(g, dir);
    const repo = "github.com/fixture/repo";
    const script = join(import.meta.dirname, "../../../skills/b-pr/scripts/pr-publication.ts");
    const run = spawnSync(process.execPath, [script, "main", "feature/x", g("rev-parse", "HEAD"), repo, repo,
      "--create", "Fixture PR", body, "--draft"], { cwd: dir, encoding: "utf8" });
    if (state === "published") {
      expect(run).toMatchObject({ status: 0, stdout: `https://${repo}/pull/1\n`, stderr: "" });
      expectCreate(log("create"), "fixture/repo", "feature/x", true);
      expect(log("create")).toContain(`--body-file\n${body}`);
    } else {
      expect(run).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("does not exist") });
      expect(log("create")).toBe("");
    }
    expect(gitState(g, dir)).toEqual(before);
    expect(log("push")).toBe("");
    expect(log("fetch")).toBe("");
  } finally {
    fixture.cleanup();
  }
});

it("--push --dry-run touches no remote or local Git metadata", async () => {
  const fixture = makePublicationFixture();
  const { dir, g, log } = fixture;
  try {
    g("fetch", "-q", "origin");
    // Keep the tracking ref stale even though the disposable remote has advanced.
    g("checkout", "-q", "main");
    g("commit", "--allow-empty", "-qm", "base advance");
    g("-c", `remote.preview-fixture.url=${join(fixture.root, "origin")}`, "push", "-q", "preview-fixture", "main");
    g("checkout", "-q", "feature/x");
    expect(g("rev-parse", "origin/main")).not.toBe(g("rev-parse", "main"));
    const before = gitState(g, dir);
    const pushBefore = log("push");
    const message = await invoke(dir, "--base main --push --dry-run");
    expect(message).toContain("[dry-run] Would create PR: feature/x → main");
    expect(gitState(g, dir)).toEqual(before);
    expect(log("api")).toBe("");
    expect(log("create")).toBe("");
    expect(log("push")).toBe(pushBefore);
    expect(log("fetch").split("\n")).toHaveLength(1);
  } finally {
    fixture.cleanup();
  }
});

function expectCreate(log: string, repo: string, head: string, draft: boolean): void {
  const args = log.split("\n");
  expect(args.slice(0, 8)).toEqual(["pr", "create", "--repo", `github.com/${repo}`, "--base", "main", "--head", head]);
  expect(args.includes("--draft")).toBe(draft);
}

function expectPush(log: string, flags: string, state: string, failure: string, before: string, sha: string): void {
  const attempted = flags === "--push" && (!failure || state === "push-error");
  expect(log !== "").toBe(attempted);
  if (attempted) expect(log.split("\n").slice(-2)).toEqual(["origin", `${sha}:refs/heads/feature/x`]);
  expect(log.includes("--force-with-lease=")).toBe(state === "rebased");
  if (state === "rebased") expect(log).toContain(`--force-with-lease=refs/heads/feature/x:${before.split("\t")[0]}`);
}
