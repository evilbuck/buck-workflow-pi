import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Publication from "../../../skills/b-pr/scripts/pr-publication.js";
import type * as GitHubConnector from "../../../skills/_shared/connectors/github.js";

const captured = {
  calls: [] as Array<[string, unknown?]>,
  handle: null as object | null,
  prompts: [] as string[],
  modelOverrides: [] as Array<string | undefined>,
  argvByBin: new Map<string, string[]>(),
};

vi.mock("../../extension-activity.js", async () => {
  const actual = await vi.importActual<typeof import("../../extension-activity.js")>(
    "../../extension-activity.js",
  );
  return {
    ...actual,
    createActivity: (opts: unknown) => {
      const handle = {
        phase: (label: string) => captured.calls.push(["phase", label]),
        ingest: (e: unknown) => captured.calls.push(["ingest", e]),
        succeed: (label: string) => captured.calls.push(["succeed", label]),
        fail: (label: string) => captured.calls.push(["fail", label]),
        dispose: () => captured.calls.push(["dispose"]),
      };
      captured.handle = handle;
      captured.calls.push(["create", opts]);
      return handle;
    },
  };
});

// runOmpModelSession internally subscribes a bridge before prompting. Our
// runOmpModelSession mock emits one normalized ActivityEvent through
// onActivity at call time and returns a literal description.
vi.mock("../../omp-models.js", async () => {
  const actual = await vi.importActual<typeof import("../../omp-models.js")>("../../omp-models.js");
  return {
    ...actual,
    runOmpModelSession: async (opts: { onActivity?: (e: unknown) => void; prompt?: string; modelOverride?: string } = {}) => {
      if (opts.prompt) captured.prompts.push(opts.prompt);
      captured.modelOverrides.push(opts.modelOverride);
      const bridge = opts.onActivity;
      if (bridge) {
        bridge({ kind: "text", delta: "delta" });
      }
      return "## What & Why\ntest description\n\n## Impact\nx\n\n## High-Level Changes\n- y";
    },
  };
});

vi.mock("../../../skills/b-pr/scripts/pr-publication.js", async (load) => ({
  ...(await load<typeof Publication>()),
  observePublication: async () => "fixture-head",
  requireLocalHead: async () => {},
}));

vi.mock("../../../skills/_shared/connectors/github.js", async (load) => ({
  ...(await load<typeof GitHubConnector>()),
  createGitHubPr: async (_cwd: string, input: Record<string, unknown>) => {
    captured.calls.push(["create-pr", input]);
    return "https://github.com/fixture/repo/pull/1";
  },
}));

vi.mock("../../subprocess.js", () => ({
  execFileCaptured: async (bin: string, args: string[]) => {
    captured.argvByBin.set(bin, args);
    return {
      code: 0,
      stdout: JSON.stringify({
        chosen_base: "main",
        current_branch: "feature/x",
        head_sha: "fixture-head",
        pr_target: { repo: "github.com/fixture/repo", headRepo: "github.com/fixture/repo", remote: "origin" },
        commits: [{ subject: "feat: add feature", author: "t" }],
        staged_files: ["feature.txt"],
        diff: "diff content",
      }),
      stderr: "",
    };
  },
}));

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "bpr-draft-"));
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@t",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@t",
  };
  const g = (a: string[]) =>
    execFileSync("git", a, { cwd: dir, encoding: "utf-8", env, stdio: ["pipe", "pipe", "pipe"] });
  g(["init", "-q", "-b", "main"]);
  execFileSync("git", ["config", "user.email", "t@t"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "t"], { cwd: dir });
  writeFileSync(join(dir, "README.md"), "# test\n");
  g(["add", "-A"]);
  g(["commit", "-qm", "init"]);
  g(["checkout", "-q", "-b", "feature/x"]);
  writeFileSync(join(dir, "feature.txt"), "hello\n");
  g(["add", "-A"]);
  g(["commit", "-qm", "feat: add feature"]);
  return dir;
}

describe("b-pr drafting", () => {
  beforeEach(() => {
    captured.calls = [];
    captured.handle = null;
    captured.prompts = [];
    captured.modelOverrides = [];
    captured.argvByBin.clear();
  });

  it("exercises preflight + Synthesizing + Creating phases; fires ingest events", async () => {
    const dir = makeRepo();
    try {
      const { wire } = await import("../index.js");
      const commands = new Map<string, { handler: (args: string, ctx: unknown) => Promise<void> }>();
      const api = {
        on: vi.fn(),
        registerCommand: (n: string, opts: { handler: (a: string, c: unknown) => Promise<void> }) =>
          commands.set(n, opts),
        registerTool: vi.fn(),
      } as unknown as Parameters<typeof wire>[0];
      wire(api);
      const handler = commands.get("b-pr")?.handler;
      if (!handler) throw new Error("not registered");
      await handler("--base main --no-cache --draft --model provider/pr-test", {
        cwd: dir,
        ui: { notify: () => {}, setStatus: () => {}, setWidget: () => {} },
      });
      const phases = captured.calls.filter((c) => c[0] === "phase").map((c) => c[1]);
      expect(phases).toContain("preflight…");
      expect(phases).toContain("Synthesizing PR description…");
      expect(phases).toContain("Creating PR…");
      expect(captured.argvByBin.get("bun")?.slice(1)).toEqual(["--base", "main", "--no-cache"]);
      expect(captured.calls).toContainEqual(["create-pr", expect.objectContaining({
        draft: true, base: "main", head: "feature/x", repo: "github.com/fixture/repo",
      })]);
      expect(captured.modelOverrides).toEqual(["provider/pr-test"]);
      // The mocked runOmpModelSession fired a text_delta event through
      // onActivity, which the runner normalized and forwarded to activity.ingest.
      expect(captured.calls.filter((c) => c[0] === "ingest").length).toBeGreaterThan(0);
      expect(captured.calls.filter((c) => c[0] === "dispose")).toHaveLength(1);
      const template = readFileSync(
        join(dirname(fileURLToPath(import.meta.url)), "../../../skills/b-pr/description-prompt.md"),
        "utf8",
      );
      const filled = template
        .replaceAll("<<IMPLEMENTATION_FILES>>", "(none)")
        .replaceAll("<<COMMITS>>", "- feat: add feature (t)")
        .replaceAll("<<PLANNING_CONTEXT>>", "(none)")
        .replaceAll("<<DIFF_STAT>>", "feature.txt | 1 +\n 1 file changed, 1 insertion(+)");
      expect(captured.prompts).toEqual([filled]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
