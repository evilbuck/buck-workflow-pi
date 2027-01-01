import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  mkdirSync,
  rmSync,
  writeFileSync,
  existsSync,
  readlinkSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  HARNESSES,
  ensureSymlink,
  detectHarnesses,
  install,
  parseArgs,
  isInsideRoot,
  verifySurfaces,
  summarize,
  isMainModule,
  runList,
  runVerify,
  runInstall,
  SHIPPED_STORAGE_FILES,
  shippedStorageFiles,
  type Harness,
} from "./install.js";

const TEST_ROOT = join("/tmp", "install-test-" + process.pid);

/**
 * Registry lookup that fails loudly when an expected harness is missing.
 */
function harnessById(id: string): Harness {
  const harness = HARNESSES.find((entry) => entry.id === id);
  if (!harness) throw new Error(`missing harness in registry: ${id}`);
  return harness;
}

/**
 * Create fake repo + home fixtures.
 * Returns { repo, home } — callers can add/remove dirs.
 */
function setupFixtures(): { repo: string; home: string } {
  const repo = join(TEST_ROOT, "repo");
  const home = join(TEST_ROOT, "home");

  // Repo: bootstrap + 2 prompts + 2 skill dirs
  mkdirSync(join(repo, "prompts"), { recursive: true });
  mkdirSync(join(repo, "skills", "b-build"), { recursive: true });
  mkdirSync(join(repo, "skills", "b-plan"), { recursive: true });
  writeFileSync(join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"), "# Bootstrap\n");
  writeFileSync(join(repo, "prompts", "b-build.md"), "# Build prompt\n");
  writeFileSync(join(repo, "prompts", "b-plan.md"), "# Plan prompt\n");
  writeFileSync(join(repo, "skills", "b-build", "SKILL.md"), "# b-build skill\n");
  writeFileSync(join(repo, "skills", "b-plan", "SKILL.md"), "# b-plan skill\n");
  for (const rel of SHIPPED_STORAGE_FILES) {
    const full = join(repo, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, "// shipped\n");
  }

  // Home: all 8 harness dirs detected
  mkdirSync(join(home, ".pi", "agent"), { recursive: true });
  mkdirSync(join(home, ".omp", "agent"), { recursive: true });
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(home, ".codex"), { recursive: true });
  mkdirSync(join(home, ".config", "opencode"), { recursive: true });
  mkdirSync(join(home, ".cursor"), { recursive: true });
  mkdirSync(join(home, ".grok"), { recursive: true });
  mkdirSync(join(home, ".gemini", "config"), { recursive: true });

  return { repo, home };
}

describe("shipped storage", () => {
  it("requires the workflow-state script and storage modules", () => {
    const source = join(TEST_ROOT, "storage-source");
    mkdirSync(source, { recursive: true });
    const report = shippedStorageFiles(source);
    expect(report.missing).toEqual(SHIPPED_STORAGE_FILES);
    expect(report.files).toContain("skills/_shared/scripts/workflow-state.ts");
    expect(report.files.some((rel) => rel.startsWith("skills/_shared/storage/"))).toBe(true);
    rmSync(source, { recursive: true, force: true });
  });
});

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------
describe("HARNESSES registry", () => {
  it("has 8 harness entries", () => {
    expect(HARNESSES).toHaveLength(8);
  });

  it("has unique ids", () => {
    const ids = HARNESSES.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("Pi is bootstrap-only", () => {
    const h = harnessById("pi");
    expect(Object.keys(h.surfaces)).toEqual(["bootstrap"]);
  });

  it("OMP is bootstrap-only", () => {
    const h = harnessById("omp");
    expect(Object.keys(h.surfaces)).toEqual(["bootstrap"]);
  });

  it("Claude has bootstrap + commands + skills", () => {
    const h = harnessById("claude");
    expect(Object.keys(h.surfaces).sort()).toEqual([
      "bootstrap",
      "commands",
      "skills",
    ]);
  });

  it("Codex is bootstrap-only", () => {
    const h = harnessById("codex");
    expect(Object.keys(h.surfaces)).toEqual(["bootstrap"]);
  });

  it("OpenCode has bootstrap + commands + skills", () => {
    const h = harnessById("opencode");
    expect(Object.keys(h.surfaces).sort()).toEqual([
      "bootstrap",
      "commands",
      "skills",
    ]);
  });

  it("Cursor has no surfaces (project-scoped only)", () => {
    const h = harnessById("cursor");
    expect(Object.keys(h.surfaces)).toHaveLength(0);
    expect(h.note).toBeDefined();
  });

  it("Grok Build has bootstrap + commands + skills", () => {
    const h = harnessById("grok");
    expect(Object.keys(h.surfaces).sort()).toEqual([
      "bootstrap",
      "commands",
      "skills",
    ]);
    expect(h.surfaces.bootstrap.dest).toBe(".grok/rules/buck-workflow.md");
  });

  it("Antigravity (agy) has bootstrap + skills under .gemini/config", () => {
    const h = harnessById("agy");
    expect(h.detectDir).toBe(".gemini/config");
    expect(Object.keys(h.surfaces).sort()).toEqual(["bootstrap", "skills"]);
    expect(h.surfaces.bootstrap.dest).toBe(".gemini/config/AGENTS.md");
    expect(h.surfaces.skills.dest).toBe(".gemini/config/skills");
    expect(h.surfaces.skills.extra).toEqual([
      "plugins/buck-workflow/skills/b-build-hard",
      "plugins/buck-workflow/skills/b-commit",
    ]);
  });
});

// ---------------------------------------------------------------------------
// ensureSymlink
// ---------------------------------------------------------------------------
describe("ensureSymlink", () => {
  beforeEach(() => mkdirSync(TEST_ROOT, { recursive: true }));
  afterEach(() => rmSync(TEST_ROOT, { recursive: true, force: true }));

  it("creates symlink when dest does not exist", () => {
    const src = join(TEST_ROOT, "source.txt");
    const dest = join(TEST_ROOT, "link.txt");
    writeFileSync(src, "content");

    const result = ensureSymlink(src, dest);

    expect(result.action).toBe("created");
    expect(readlinkSync(dest)).toBe(src);
  });

  it("creates parent directories", () => {
    const src = join(TEST_ROOT, "source.txt");
    const dest = join(TEST_ROOT, "a", "b", "c", "link.txt");
    writeFileSync(src, "content");

    const result = ensureSymlink(src, dest);

    expect(result.action).toBe("created");
    expect(readlinkSync(dest)).toBe(src);
  });

  it("skips when dest already points to correct target", () => {
    const src = join(TEST_ROOT, "source.txt");
    const dest = join(TEST_ROOT, "link.txt");
    writeFileSync(src, "content");
    symlinkSync(src, dest);

    const result = ensureSymlink(src, dest);

    expect(result.action).toBe("skipped");
  });

  it("replaces when dest points to wrong target", () => {
    const src = join(TEST_ROOT, "source.txt");
    const wrong = join(TEST_ROOT, "wrong.txt");
    const dest = join(TEST_ROOT, "link.txt");
    writeFileSync(src, "content");
    writeFileSync(wrong, "wrong");
    symlinkSync(wrong, dest);

    const result = ensureSymlink(src, dest);

    expect(result.action).toBe("replaced");
    expect(readlinkSync(dest)).toBe(src);
  });

  it("replaces a dangling symlink instead of throwing EEXIST", () => {
    const src = join(TEST_ROOT, "source.txt");
    const dest = join(TEST_ROOT, "link.txt");
    writeFileSync(src, "content");
    symlinkSync(join(TEST_ROOT, "gone.txt"), dest);

    const result = ensureSymlink(src, dest);

    expect(result.action).toBe("replaced");
    expect(readlinkSync(dest)).toBe(src);
  });

  it("returns conflict when dest is a real file and force=false", () => {
    const src = join(TEST_ROOT, "source.txt");
    const dest = join(TEST_ROOT, "real.txt");
    writeFileSync(src, "content");
    writeFileSync(dest, "real content");

    const result = ensureSymlink(src, dest);

    expect(result.action).toBe("conflict");
    expect(readFileSync(dest, "utf8")).toBe("real content");
  });

  it("replaces real file when force=true", () => {
    const src = join(TEST_ROOT, "source.txt");
    const dest = join(TEST_ROOT, "real.txt");
    writeFileSync(src, "content");
    writeFileSync(dest, "real content");

    const result = ensureSymlink(src, dest, { force: true });

    expect(result.action).toBe("replaced");
    expect(readlinkSync(dest)).toBe(src);
  });

  it("dryRun reports created but does not write", () => {
    const src = join(TEST_ROOT, "source.txt");
    const dest = join(TEST_ROOT, "link.txt");
    writeFileSync(src, "content");

    const result = ensureSymlink(src, dest, { dryRun: true });

    expect(result.action).toBe("created");
    expect(existsSync(dest)).toBe(false);
  });

  it("dryRun reports replaced but does not change existing symlink", () => {
    const src = join(TEST_ROOT, "source.txt");
    const wrong = join(TEST_ROOT, "wrong.txt");
    const dest = join(TEST_ROOT, "link.txt");
    writeFileSync(src, "content");
    writeFileSync(wrong, "wrong");
    symlinkSync(wrong, dest);

    const result = ensureSymlink(src, dest, { dryRun: true });

    expect(result.action).toBe("replaced");
    expect(readlinkSync(dest)).toBe(wrong); // unchanged
  });

  it("returns conflict for directories without force", () => {
    const src = join(TEST_ROOT, "source.txt");
    const dest = join(TEST_ROOT, "adir");
    writeFileSync(src, "content");
    mkdirSync(dest);

    const result = ensureSymlink(src, dest);

    expect(result.action).toBe("conflict");
  });
});

// ---------------------------------------------------------------------------
// detectHarnesses
// ---------------------------------------------------------------------------
describe("detectHarnesses", () => {
  beforeEach(() => mkdirSync(TEST_ROOT, { recursive: true }));
  afterEach(() => rmSync(TEST_ROOT, { recursive: true, force: true }));

  it("detects harnesses whose detectDir exists under home", () => {
    const home = join(TEST_ROOT, "home");
    mkdirSync(join(home, ".pi", "agent"), { recursive: true });
    mkdirSync(join(home, ".claude"), { recursive: true });

    const detected = detectHarnesses(home);

    const ids = detected.map((h) => h.id);
    expect(ids).toContain("pi");
    expect(ids).toContain("claude");
    expect(ids).not.toContain("omp");
  });

  it("returns empty array when no harness dirs exist", () => {
    const home = join(TEST_ROOT, "empty-home");
    mkdirSync(home);

    const detected = detectHarnesses(home);

    expect(detected).toEqual([]);
  });

  it("detects all eight when all dirs present", () => {
    const home = join(TEST_ROOT, "home");
    mkdirSync(join(home, ".pi", "agent"), { recursive: true });
    mkdirSync(join(home, ".omp", "agent"), { recursive: true });
    mkdirSync(join(home, ".claude"), { recursive: true });
    mkdirSync(join(home, ".codex"), { recursive: true });
    mkdirSync(join(home, ".config", "opencode"), { recursive: true });
    mkdirSync(join(home, ".cursor"), { recursive: true });
    mkdirSync(join(home, ".grok"), { recursive: true });
    mkdirSync(join(home, ".gemini", "config"), { recursive: true });

    const detected = detectHarnesses(home);

    expect(detected).toHaveLength(8);
  });
});

// ---------------------------------------------------------------------------
// install
// ---------------------------------------------------------------------------
describe("install", () => {
  beforeEach(() => mkdirSync(TEST_ROOT, { recursive: true }));
  afterEach(() => rmSync(TEST_ROOT, { recursive: true, force: true }));

  it("creates bootstrap symlink for Pi", () => {
    const { repo, home } = setupFixtures();

    const result = install({ source: repo, home });

    const link = join(home, ".pi", "agent", "AGENTS.md");
    expect(existsSync(link)).toBe(true);
    expect(readlinkSync(link)).toBe(join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"));
    expect(result.exitCode).toBe(0);
  });

  it("Pi and OMP get bootstrap-only (no commands or skills)", () => {
    const { repo, home } = setupFixtures();

    install({ source: repo, home });

    // Pi: only AGENTS.md, no commands/skills dirs created
    expect(existsSync(join(home, ".pi", "agent", "AGENTS.md"))).toBe(true);
    expect(existsSync(join(home, ".pi", "commands"))).toBe(false);
    expect(existsSync(join(home, ".pi", "skills"))).toBe(false);

    // OMP: same
    expect(existsSync(join(home, ".omp", "agent", "AGENTS.md"))).toBe(true);
    expect(existsSync(join(home, ".omp", "commands"))).toBe(false);
    expect(existsSync(join(home, ".omp", "skills"))).toBe(false);
  });

  it("Claude gets bootstrap + commands + skills", () => {
    const { repo, home } = setupFixtures();

    install({ source: repo, home });

    // Bootstrap (renamed to CLAUDE.md)
    const claudeBootstrap = join(home, ".claude", "CLAUDE.md");
    expect(existsSync(claudeBootstrap)).toBe(true);
    expect(readlinkSync(claudeBootstrap)).toBe(
      join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"),
    );

    // Commands
    expect(readlinkSync(join(home, ".claude", "commands", "b-build.md"))).toBe(
      join(repo, "prompts", "b-build.md"),
    );
    expect(readlinkSync(join(home, ".claude", "commands", "b-plan.md"))).toBe(
      join(repo, "prompts", "b-plan.md"),
    );

    // Skills
    expect(
      readlinkSync(join(home, ".claude", "skills", "b-build")),
    ).toBe(join(repo, "skills", "b-build"));
    expect(
      readlinkSync(join(home, ".claude", "skills", "b-plan")),
    ).toBe(join(repo, "skills", "b-plan"));
  });

  it("Grok Build gets bootstrap + commands + skills", () => {
    const { repo, home } = setupFixtures();

    install({ source: repo, home, harnessIds: ["grok"] });

    const grokBootstrap = join(home, ".grok", "rules", "buck-workflow.md");
    expect(existsSync(grokBootstrap)).toBe(true);
    expect(readlinkSync(grokBootstrap)).toBe(
      join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"),
    );

    expect(readlinkSync(join(home, ".grok", "commands", "b-build.md"))).toBe(
      join(repo, "prompts", "b-build.md"),
    );
    expect(readlinkSync(join(home, ".grok", "commands", "b-plan.md"))).toBe(
      join(repo, "prompts", "b-plan.md"),
    );

    expect(readlinkSync(join(home, ".grok", "skills", "b-build"))).toBe(
      join(repo, "skills", "b-build"),
    );
    expect(readlinkSync(join(home, ".grok", "skills", "b-plan"))).toBe(
      join(repo, "skills", "b-plan"),
    );
  });

  it("Antigravity (agy) gets bootstrap + canonical and extra wrapper skills", () => {
    const { repo, home } = setupFixtures();
    mkdirSync(join(repo, "plugins", "buck-workflow", "skills", "b-build-hard"), {
      recursive: true,
    });
    mkdirSync(join(repo, "plugins", "buck-workflow", "skills", "b-commit"), {
      recursive: true,
    });
    writeFileSync(
      join(repo, "plugins", "buck-workflow", "skills", "b-build-hard", "SKILL.md"),
      "# b-build-hard\n",
    );
    writeFileSync(
      join(repo, "plugins", "buck-workflow", "skills", "b-commit", "SKILL.md"),
      "# b-commit\n",
    );

    const result = install({ source: repo, home, harnessIds: ["agy"] });
    expect(result.exitCode).toBe(0);

    expect(readlinkSync(join(home, ".gemini", "config", "AGENTS.md"))).toBe(
      join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"),
    );
    expect(readlinkSync(join(home, ".gemini", "config", "skills", "b-build"))).toBe(
      join(repo, "skills", "b-build"),
    );
    expect(readlinkSync(join(home, ".gemini", "config", "skills", "b-plan"))).toBe(
      join(repo, "skills", "b-plan"),
    );
    expect(
      readlinkSync(join(home, ".gemini", "config", "skills", "b-build-hard")),
    ).toBe(join(repo, "plugins", "buck-workflow", "skills", "b-build-hard"));
    expect(
      readlinkSync(join(home, ".gemini", "config", "skills", "b-commit")),
    ).toBe(join(repo, "plugins", "buck-workflow", "skills", "b-commit"));

    const verified = verifySurfaces({ source: repo, home, harnessIds: ["agy"] });
    expect(verified.exitCode).toBe(0);
    expect(verified.results.every((r) => r.state === "linked-here")).toBe(true);
    // 1 bootstrap + 3 canonical skill dirs (_shared, b-build, b-plan) + 2 extra
    expect(verified.results).toHaveLength(6);
  });

  it("does not auto-detect Antigravity until .gemini/config exists", () => {
    const { repo, home } = setupFixtures();
    rmSync(join(home, ".gemini"), { recursive: true, force: true });

    const result = install({ source: repo, home });

    expect(result.exitCode).toBe(0);
    expect(result.results.some((r) => r.harness === "agy")).toBe(false);
    expect(existsSync(join(home, ".pi", "agent", "AGENTS.md"))).toBe(true);
    expect(existsSync(join(home, ".gemini"))).toBe(false);
  });

  it("explicit --harness agy creates the config dir when Antigravity has not", () => {
    const { repo, home } = setupFixtures();
    rmSync(join(home, ".gemini"), { recursive: true, force: true });
    mkdirSync(join(repo, "plugins", "buck-workflow", "skills", "b-commit"), {
      recursive: true,
    });
    writeFileSync(
      join(repo, "plugins", "buck-workflow", "skills", "b-commit", "SKILL.md"),
      "# b-commit\n",
    );

    const result = install({ source: repo, home, harnessIds: [" agy ", "agy"] });

    expect(result.exitCode).toBe(0);
    expect(result.unknownIds).toEqual([]);
    expect(readlinkSync(join(home, ".gemini", "config", "AGENTS.md"))).toBe(
      join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"),
    );
    expect(readlinkSync(join(home, ".gemini", "config", "skills", "b-commit"))).toBe(
      join(repo, "plugins", "buck-workflow", "skills", "b-commit"),
    );
    expect(existsSync(join(home, ".claude", "CLAUDE.md"))).toBe(false);
    expect(result.results.filter((r) => r.dest.endsWith("b-commit"))).toHaveLength(1);
  });

  it("refuses an unknown harness id and writes nothing", () => {
    const { repo, home } = setupFixtures();

    const result = install({ source: repo, home, harnessIds: ["agy", "nope"] });

    expect(result.exitCode).toBe(1);
    expect(result.unknownIds).toEqual(["nope"]);
    expect(result.results).toEqual([]);
    expect(existsSync(join(home, ".gemini", "config", "AGENTS.md"))).toBe(false);
    expect(existsSync(join(home, ".pi", "agent", "AGENTS.md"))).toBe(false);
  });

  it("dryRun reports actions but writes nothing", () => {
    const { repo, home } = setupFixtures();

    const result = install({ source: repo, home, dryRun: true });

    expect(result.exitCode).toBe(0);
    // Nothing should be created
    expect(existsSync(join(home, ".pi", "agent", "AGENTS.md"))).toBe(false);
    expect(existsSync(join(home, ".claude", "CLAUDE.md"))).toBe(false);
    // But results should report planned actions
    expect(result.results.length).toBeGreaterThan(0);
  });

  it("idempotent: second run reports all skipped", () => {
    const { repo, home } = setupFixtures();

    install({ source: repo, home });
    const result2 = install({ source: repo, home });

    const actions = result2.results.map((r) => r.action);
    expect(actions.every((a) => a === "skipped")).toBe(true);
    expect(result2.exitCode).toBe(0);
  });

  it("returns exitCode 1 when zero harnesses detected", () => {
    const repo = join(TEST_ROOT, "repo");
    const home = join(TEST_ROOT, "empty-home");
    mkdirSync(join(repo, "prompts"), { recursive: true });
    mkdirSync(home, { recursive: true });
    writeFileSync(join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"), "# Bootstrap\n");

    const result = install({ source: repo, home });

    expect(result.exitCode).toBe(1);
  });

  it("limits to --harness filter", () => {
    const { repo, home } = setupFixtures();

    const result = install({ source: repo, home, harnessIds: ["pi"] });

    // Only Pi should be wired
    expect(existsSync(join(home, ".pi", "agent", "AGENTS.md"))).toBe(true);
    expect(existsSync(join(home, ".omp", "agent", "AGENTS.md"))).toBe(false);
    expect(existsSync(join(home, ".claude", "CLAUDE.md"))).toBe(false);
    expect(result.exitCode).toBe(0);
  });

  it("reports a copied bootstrap as a copy, not a generic conflict", () => {
    const { repo, home } = setupFixtures();
    writeFileSync(join(home, ".pi", "agent", "AGENTS.md"), "# stale copy\n");

    const result = install({ source: repo, home, harnessIds: ["pi"] });
    const pi = result.results[0];

    expect(pi.action).toBe("conflict");
    expect(pi.message).toContain("Copied bootstrap detected");
    expect(pi.message).toContain("--force");
    expect(result.exitCode).toBe(1);
  });

  it("marks a relink from another checkout as cross-root", () => {
    const { repo, home } = setupFixtures();
    const repoB = join(TEST_ROOT, "repoB");
    mkdirSync(repoB, { recursive: true });
    writeFileSync(join(repoB, "GLOBAL_OR_PROJECT-AGENTS.md"), "# B\n");
    mkdirSync(join(home, ".pi", "agent"), { recursive: true });
    symlinkSync(
      join(repoB, "GLOBAL_OR_PROJECT-AGENTS.md"),
      join(home, ".pi", "agent", "AGENTS.md"),
    );

    const result = install({ source: repo, home, harnessIds: ["pi"] });
    const pi = result.results[0];

    expect(pi.action).toBe("replaced");
    expect(pi.crossRoot).toBe(true);
    expect(pi.oldRoot).toBe(repoB);
  });
});

// ---------------------------------------------------------------------------
// parseArgs
// ---------------------------------------------------------------------------
describe("parseArgs", () => {
  it("returns defaults with no args", () => {
    const args = parseArgs([]);
    expect(args).toEqual({
      dryRun: false,
      force: false,
      extras: false,
      source: null,
      harnessIds: null,
      list: false,
      verify: false,
      help: false,
      command: null,
      hooksAction: null,
      repo: null,
      profile: "full",
    });
  });

  it("parses the hooks subcommand and its options", () => {
    const args = parseArgs(["hooks", "install", "--repo", "/tmp/x", "--profile", "fast"]);
    expect(args.command).toBe("hooks");
    expect(args.hooksAction).toBe("install");
    expect(args.repo).toBe("/tmp/x");
    expect(args.profile).toBe("fast");
  });

  it("parses --verify", () => {
    expect(parseArgs(["--verify"]).verify).toBe(true);
  });

  it("parses --dry-run", () => {
    expect(parseArgs(["--dry-run"]).dryRun).toBe(true);
  });

  it("parses --force", () => {
    expect(parseArgs(["--force"]).force).toBe(true);
  });

  it("parses --source <path>", () => {
    expect(parseArgs(["--source", "/foo/bar"]).source).toBe("/foo/bar");
  });
  it("rejects a value flag without a value", () => {
    expect(() => parseArgs(["--repo"])).toThrow(/requires a value/);
  });

  it("rejects unknown options", () => {
    expect(() => parseArgs(["--nope"])).toThrow(/unknown option/);
  });

  it("rejects leftover positional tokens after --harness", () => {
    expect(() => parseArgs(["--harness", "pi", "claude"])).toThrow(/unexpected argument/);
  });


  it("parses --harness ids (comma-separated)", () => {
    expect(parseArgs(["--harness", "pi,claude"]).harnessIds).toEqual([
      "pi",
      "claude",
    ]);
  });

  it("parses --list", () => {
    expect(parseArgs(["--list"]).list).toBe(true);
  });

  it("parses --help", () => {
    expect(parseArgs(["--help"]).help).toBe(true);
  });

  it("parses combined flags", () => {
    const args = parseArgs(["--dry-run", "--force", "--harness", "opencode"]);
    expect(args).toMatchObject({
      dryRun: true,
      force: true,
      harnessIds: ["opencode"],
    });
  });
});

// ---------------------------------------------------------------------------
// isInsideRoot
// ---------------------------------------------------------------------------
describe("isInsideRoot", () => {
  it("treats the root itself as inside", () => {
    expect(isInsideRoot("/x/repo", "/x/repo")).toBe(true);
  });

  it("accepts a path under the root", () => {
    expect(isInsideRoot("/x/repo/skills/b-plan", "/x/repo")).toBe(true);
  });

  it("rejects a sibling that shares the root's name prefix", () => {
    expect(isInsideRoot("/x/repo-old/skills/b-plan", "/x/repo")).toBe(false);
  });

  it("normalizes both paths before comparing", () => {
    expect(isInsideRoot("/x/repo/../repo/prompts", "/x/repo")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// ensureSymlink — source-root awareness
// ---------------------------------------------------------------------------
describe("ensureSymlink source-root awareness", () => {
  beforeEach(() => mkdirSync(TEST_ROOT, { recursive: true }));
  afterEach(() => rmSync(TEST_ROOT, { recursive: true, force: true }));

  const BOOTSTRAP = "GLOBAL_OR_PROJECT-AGENTS.md";

  /** Create a repo fixture with a bootstrap file, return its root. */
  function makeRepo(name: string): string {
    const root = join(TEST_ROOT, name);
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, BOOTSTRAP), `# ${name}\n`);
    return root;
  }

  it("does not flag a stale link that still points inside the same source root", () => {
    const root = makeRepo("repoA");
    writeFileSync(join(root, "OLD-BOOTSTRAP.md"), "# old\n");
    const dest = join(TEST_ROOT, "home", "AGENTS.md");

    ensureSymlink(join(root, "OLD-BOOTSTRAP.md"), dest, {});
    const res = ensureSymlink(join(root, BOOTSTRAP), dest, {
      sourceRoot: root,
      relPath: BOOTSTRAP,
    });

    expect(res.action).toBe("replaced");
    expect(res.crossRoot).toBeFalsy();
  });

  it("flags a link resolving to a different source root and names both roots", () => {
    const rootA = makeRepo("repoA");
    const rootB = makeRepo("repoB");
    const dest = join(TEST_ROOT, "home", "AGENTS.md");

    ensureSymlink(join(rootB, BOOTSTRAP), dest, {});
    const res = ensureSymlink(join(rootA, BOOTSTRAP), dest, {
      sourceRoot: rootA,
      relPath: BOOTSTRAP,
    });

    expect(res.action).toBe("replaced");
    expect(res.crossRoot).toBe(true);
    expect(res.oldRoot).toBe(rootB);
    expect(res.message).toContain(rootB);
    expect(res.message).toContain(rootA);
    expect(readlinkSync(dest)).toBe(join(rootA, BOOTSTRAP));
  });

  it("resolves a relative link target before classifying it", () => {
    const rootA = makeRepo("repoA");
    const rootB = makeRepo("repoB");
    const dest = join(TEST_ROOT, "home", "AGENTS.md");
    mkdirSync(join(TEST_ROOT, "home"), { recursive: true });
    symlinkSync(join("..", "repoB", BOOTSTRAP), dest);

    const res = ensureSymlink(join(rootA, BOOTSTRAP), dest, {
      sourceRoot: rootA,
      relPath: BOOTSTRAP,
    });

    expect(res.crossRoot).toBe(true);
    expect(res.oldRoot).toBe(rootB);
  });

  it("keeps the original behavior when no sourceRoot is supplied", () => {
    const rootA = makeRepo("repoA");
    const rootB = makeRepo("repoB");
    const dest = join(TEST_ROOT, "home", "AGENTS.md");

    ensureSymlink(join(rootB, BOOTSTRAP), dest, {});
    const res = ensureSymlink(join(rootA, BOOTSTRAP), dest, {});

    expect(res.action).toBe("replaced");
    expect(res.crossRoot).toBeFalsy();
    expect(res.message).toContain("Replaced stale link");
  });
});

// ---------------------------------------------------------------------------
// verifySurfaces
// ---------------------------------------------------------------------------
describe("verifySurfaces", () => {
  beforeEach(() => mkdirSync(TEST_ROOT, { recursive: true }));
  afterEach(() => rmSync(TEST_ROOT, { recursive: true, force: true }));

  const BOOTSTRAP = "GLOBAL_OR_PROJECT-AGENTS.md";

  /** Every entry under `dir`, with symlink targets, sorted — for write detection. */
  function snapshotTree(dir: string): string[] {
    const out: string[] = [];
    const walk = (d: string, prefix: string): void => {
      for (const entry of readdirSync(d, { withFileTypes: true })) {
        const full = join(d, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isSymbolicLink()) out.push(`${rel} -> ${readlinkSync(full)}`);
        else if (entry.isDirectory()) {
          out.push(`${rel}/`);
          walk(full, rel);
        } else out.push(rel);
      }
    };
    walk(dir, "");
    return out.sort();
  }

  it("reports every surface as linked-here after a clean install", () => {
    const { repo, home } = setupFixtures();
    install({ source: repo, home });

    const result = verifySurfaces({ source: repo, home });

    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.every((r) => r.state === "linked-here")).toBe(true);
    expect(result.roots).toEqual([repo]);
    expect(result.exitCode).toBe(0);
  });

  // Exercise the public install/verify paths against real filesystem symlink chains.
  it("verifies an indirect OpenCode bootstrap pointing into the checkout", () => {
    const { repo, home } = setupFixtures();
    const intermediate = join(home, ".agents", "AGENTS.md");
    const dest = join(home, ".config", "opencode", "AGENTS.md");
    mkdirSync(dirname(intermediate), { recursive: true });
    symlinkSync(join(repo, BOOTSTRAP), intermediate);
    symlinkSync(intermediate, dest);

    const result = verifySurfaces({ source: repo, home, harnessIds: ["opencode"] });
    const bootstrap = result.results.find((row) => row.surface === "bootstrap");
    expect(bootstrap?.state).toBe("linked-here");
    expect(bootstrap?.target).toBe(join(repo, BOOTSTRAP));
    expect(bootstrap?.root).toBe(repo);
    expect(result.exitCode).toBe(0);
  });

  it("leaves an indirect OpenCode bootstrap in place on install", () => {
    const { repo, home } = setupFixtures();
    const intermediate = join(home, ".agents", "AGENTS.md");
    const dest = join(home, ".config", "opencode", "AGENTS.md");
    mkdirSync(dirname(intermediate), { recursive: true });
    symlinkSync(join(repo, BOOTSTRAP), intermediate);
    symlinkSync(intermediate, dest);

    const result = install({ source: repo, home, harnessIds: ["opencode"] });
    expect(result.results.find((row) => row.surface === "bootstrap")?.action).toBe("skipped");
    expect(readlinkSync(dest)).toBe(intermediate);
  });

  it("flags an indirect bootstrap pointing into another checkout", () => {
    const { repo, home } = setupFixtures();
    const repoB = join(TEST_ROOT, "repoB");
    const intermediate = join(home, ".agents", "AGENTS.md");
    const dest = join(home, ".config", "opencode", "AGENTS.md");
    mkdirSync(repoB, { recursive: true });
    mkdirSync(dirname(intermediate), { recursive: true });
    writeFileSync(join(repoB, BOOTSTRAP), "# Other checkout\n");
    symlinkSync(join(repoB, BOOTSTRAP), intermediate);
    symlinkSync(intermediate, dest);

    const result = verifySurfaces({ source: repo, home, harnessIds: ["opencode"] });
    expect(result.results.find((row) => row.surface === "bootstrap")?.state).toBe("linked-elsewhere");
    expect(result.exitCode).toBe(1);
  });

  it("reports and repairs a dangling indirect bootstrap", () => {
    const { repo, home } = setupFixtures();
    const intermediate = join(home, ".agents", "AGENTS.md");
    const dest = join(home, ".config", "opencode", "AGENTS.md");
    mkdirSync(dirname(intermediate), { recursive: true });
    symlinkSync(join(TEST_ROOT, "gone.md"), intermediate);
    symlinkSync(intermediate, dest);

    const verified = verifySurfaces({ source: repo, home, harnessIds: ["opencode"] });
    expect(verified.results.find((row) => row.surface === "bootstrap")?.state).toBe("dangling");
    expect(verified.exitCode).toBe(1);
    const result = install({ source: repo, home, harnessIds: ["opencode"] });
    expect(result.results.find((row) => row.surface === "bootstrap")?.action).toBe("replaced");
    expect(readlinkSync(dest)).toBe(join(repo, BOOTSTRAP));
  });

  it("flags a harness pointed at a second checkout and names both roots", () => {
    const { repo, home } = setupFixtures();
    const repoB = join(TEST_ROOT, "repoB");
    mkdirSync(repoB, { recursive: true });
    writeFileSync(join(repoB, BOOTSTRAP), "# B\n");

    install({ source: repo, home });
    const codexDest = join(home, ".codex", "AGENTS.md");
    unlinkSync(codexDest);
    symlinkSync(join(repoB, BOOTSTRAP), codexDest);

    const result = verifySurfaces({ source: repo, home });
    const codex = result.results.find((r) => r.harness === "codex");

    expect(codex?.state).toBe("linked-elsewhere");
    expect(codex?.root).toBe(repoB);
    expect(result.roots.slice().sort()).toEqual([repo, repoB].sort());
    expect(result.exitCode).toBe(1);
  });

  it("flags a copied bootstrap as a real file", () => {
    const { repo, home } = setupFixtures();
    writeFileSync(join(home, ".pi", "agent", "AGENTS.md"), "# stale copy\n");

    const result = verifySurfaces({ source: repo, home, harnessIds: ["pi"] });

    expect(result.results).toHaveLength(1);
    expect(result.results[0].state).toBe("real-file");
    expect(result.exitCode).toBe(1);
  });

  it("flags a symlink whose target no longer exists", () => {
    const { repo, home } = setupFixtures();
    install({ source: repo, home, harnessIds: ["pi"] });
    rmSync(join(repo, BOOTSTRAP));

    const result = verifySurfaces({ source: repo, home, harnessIds: ["pi"] });

    expect(result.results[0].state).toBe("dangling");
    expect(result.exitCode).toBe(1);
  });

  it("install repairs a dangling link that verify reported", () => {
    const { repo, home } = setupFixtures();
    const dest = join(home, ".pi", "agent", "AGENTS.md");
    symlinkSync(join(TEST_ROOT, "gone.md"), dest);

    const verified = verifySurfaces({ source: repo, home, harnessIds: ["pi"] });
    expect(verified.results[0].state).toBe("dangling");
    expect(verified.exitCode).toBe(1);

    const result = install({ source: repo, home, harnessIds: ["pi"] });

    expect(result.exitCode).toBe(0);
    expect(readlinkSync(dest)).toBe(join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"));
  });

  it("reports uninstalled surfaces as missing without failing", () => {
    const { repo, home } = setupFixtures();

    const result = verifySurfaces({ source: repo, home });

    expect(result.results.every((r) => r.state === "missing")).toBe(true);
    expect(result.roots).toEqual([]);
    expect(result.exitCode).toBe(0);
  });

  it("writes nothing — no links, no parent directories", () => {
    const { repo, home } = setupFixtures();
    const before = snapshotTree(home);

    verifySurfaces({ source: repo, home });

    expect(snapshotTree(home)).toEqual(before);
  });

  it("honors the harness filter", () => {
    const { repo, home } = setupFixtures();
    install({ source: repo, home });

    const result = verifySurfaces({ source: repo, home, harnessIds: ["pi"] });

    expect(result.results.map((r) => r.harness)).toEqual(["pi"]);
  });
});

// ---------------------------------------------------------------------------
// summarize
// ---------------------------------------------------------------------------
describe("summarize", () => {
  it("counts every action, not just created and skipped", () => {
    const counts = summarize([
      { action: "created" },
      { action: "replaced" },
      { action: "replaced", crossRoot: true },
      { action: "skipped" },
      { action: "skipped" },
      { action: "conflict" },
    ]);

    expect(counts).toEqual({
      created: 1,
      replaced: 2,
      skipped: 2,
      conflict: 1,
      moved: 1,
    });
  });

  it("returns zeros for an empty run", () => {
    expect(summarize([])).toEqual({
      created: 0,
      replaced: 0,
      skipped: 0,
      conflict: 0,
      moved: 0,
    });
  });
});

// ---------------------------------------------------------------------------
// isMainModule
// ---------------------------------------------------------------------------
describe("isMainModule", () => {
  beforeEach(() => mkdirSync(TEST_ROOT, { recursive: true }));
  afterEach(() => rmSync(TEST_ROOT, { recursive: true, force: true }));

  it("matches when the invoked path traverses a symlinked directory", () => {
    const real = join(TEST_ROOT, "realdir");
    mkdirSync(real, { recursive: true });
    const file = join(real, "install.ts");
    writeFileSync(file, "// script\n");
    const linkDir = join(TEST_ROOT, "linkdir");
    symlinkSync(real, linkDir);

    expect(isMainModule(join(linkDir, "install.ts"), file)).toBe(true);
  });

  it("does not match a different file", () => {
    expect(isMainModule("/x/a.ts", "/x/b.ts")).toBe(false);
  });

  it("returns false when there is no invoked path", () => {
    expect(isMainModule(undefined, "/x/a.ts")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// CLI command handlers
// ---------------------------------------------------------------------------
describe("CLI handlers", () => {
  let out: string[];

  beforeEach(() => {
    mkdirSync(TEST_ROOT, { recursive: true });
    out = [];
    vi.spyOn(console, "log").mockImplementation((...a) => out.push(a.join(" ")));
    vi.spyOn(console, "error").mockImplementation((...a) => out.push(a.join(" ")));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(TEST_ROOT, { recursive: true, force: true });
  });

  const text = () => out.join("\n");

  /** Repoint one already-installed destination at a second checkout. */
  function splitOff(home: string, repoBName: string, relDest: string): string {
    const repoB = join(TEST_ROOT, repoBName);
    mkdirSync(repoB, { recursive: true });
    writeFileSync(join(repoB, "GLOBAL_OR_PROJECT-AGENTS.md"), "# B\n");
    const dest = join(home, relDest);
    mkdirSync(dirname(dest), { recursive: true });
    if (existsSync(dest)) unlinkSync(dest);
    symlinkSync(join(repoB, "GLOBAL_OR_PROJECT-AGENTS.md"), dest);
    return repoB;
  }

  it("verify succeeds on a single-root install", () => {
    const { repo, home } = setupFixtures();
    install({ source: repo, home });

    expect(runVerify({ harnessIds: null }, home, repo)).toBe(0);
    expect(text()).toContain("Source roots in use: 1");
  });

  it("verify fails with a split verdict naming the foreign root", () => {
    const { repo, home } = setupFixtures();
    install({ source: repo, home });
    const repoB = splitOff(home, "repoB", ".codex/AGENTS.md");

    expect(runVerify({ harnessIds: null }, home, repo)).toBe(1);
    expect(text()).toContain("Source roots in use: 2");
    expect(text()).toContain("Split detected");
    expect(text()).toContain(repoB);
  });

  it("verify fails on a copied bootstrap and says it is a copy", () => {
    const { repo, home } = setupFixtures();
    writeFileSync(join(home, ".pi", "agent", "AGENTS.md"), "# copy\n");

    expect(runVerify({ harnessIds: ["pi"] }, home, repo)).toBe(1);
    expect(text()).toContain("real file");
  });

  it("install reports how many destinations moved between roots", () => {
    const { repo, home } = setupFixtures();
    const repoB = splitOff(home, "repoB", ".pi/agent/AGENTS.md");

    const code = runInstall({ harnessIds: ["pi"] }, home, repo);

    expect(code).toBe(0);
    expect(text()).toContain(repoB);
    expect(text()).toContain("1 moved from another source root");
  });

  it("both commands fail when no harness is installed", () => {
    const { repo } = setupFixtures();
    const home = join(TEST_ROOT, "empty-home");
    mkdirSync(home, { recursive: true });

    expect(runVerify({ harnessIds: null }, home, repo)).toBe(1);
    expect(runInstall({ harnessIds: null }, home, repo)).toBe(1);
    expect(text()).toContain("No harnesses detected");
  });

  it("names an unknown harness instead of saying none are installed", () => {
    const { repo, home } = setupFixtures();

    expect(runInstall({ harnessIds: ["nope"] }, home, repo)).toBe(1);
    expect(text()).toContain("Unknown harness: nope");
    expect(text()).toContain("agy");
    expect(text()).not.toContain("No harnesses detected");
    expect(existsSync(join(home, ".pi", "agent", "AGENTS.md"))).toBe(false);
  });

  it("verify names an unknown harness", () => {
    const { repo, home } = setupFixtures();

    expect(runVerify({ harnessIds: ["nope"] }, home, repo)).toBe(1);
    expect(text()).toContain("Unknown harness: nope");
    expect(text()).toContain("Known:");
  });

  it("wires an explicit harness whose detect directory is absent", () => {
    const { repo, home } = setupFixtures();
    rmSync(join(home, ".gemini"), { recursive: true, force: true });

    expect(runInstall({ harnessIds: ["agy"] }, home, repo)).toBe(0);
    expect(readlinkSync(join(home, ".gemini", "config", "AGENTS.md"))).toBe(
      join(repo, "GLOBAL_OR_PROJECT-AGENTS.md"),
    );
    expect(text()).toContain("[agy:bootstrap]");
  });

  it("verify lists an explicit harness that is not detected yet", () => {
    const { repo, home } = setupFixtures();
    rmSync(join(home, ".gemini"), { recursive: true, force: true });

    expect(runVerify({ harnessIds: ["agy"] }, home, repo)).toBe(0);
    expect(text()).toContain("not installed");
    expect(text()).toContain(join(home, ".gemini", "config", "AGENTS.md"));
    expect(text()).not.toContain("No harnesses detected");
  });

  it("list reports the source the links would resolve from", () => {
    const { repo, home } = setupFixtures();

    expect(runList(home, repo)).toBe(0);
    expect(text()).toContain(repo);
  });
});

// ---------------------------------------------------------------------------
// CLI end-to-end — the script must actually run when invoked
// ---------------------------------------------------------------------------
describe("CLI entry point", () => {
  beforeEach(() => mkdirSync(TEST_ROOT, { recursive: true }));
  afterEach(() => rmSync(TEST_ROOT, { recursive: true, force: true }));

  const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "install.ts");
  const runAt = (source: string, home: string) => (...flags: string[]) => {
    const proc = spawnSync("bun", [SCRIPT, "--source", source, ...flags], {
      cwd: home, env: { PATH: process.env.PATH, HOME: home }, encoding: "utf8",
    });
    return { status: proc.status, text: proc.stdout + proc.stderr };
  };

  function writeExtrasFixture(source: string, skills: string[], prompts: string[]): void {
    writeFileSync(join(source, "skills/manifest.json"), JSON.stringify({
      extras: skills.map((id) => ({ id })),
      extra_prompts: Object.fromEntries(prompts.map((id) => [id, { skill: id }])),
    }));
  }

  it("runs when invoked through a symlinked directory", () => {
    // Regression guard: comparing argv[1] to import.meta.url without
    // resolving real paths made the CLI exit 0 having done nothing.
    const linkDir = join(TEST_ROOT, "linked-scripts");
    symlinkSync(dirname(SCRIPT), linkDir);
    const { home } = setupFixtures();

    const proc = spawnSync("bun", [join(linkDir, "install.ts"), "--list"], {
      env: { ...process.env, HOME: home },
      encoding: "utf8",
    });

    expect(proc.status).toBe(0);
    expect(proc.stdout).toContain("Detected harnesses");
  });

  it("previews and installs extras only when opted in, without changing core links", () => {
    const { home } = setupFixtures();
    const source = dirname(dirname(SCRIPT));
    const run = runAt(source, home);
    const extras = {
      ".claude/skills/manage-herdr-panes": "extras/skills/manage-herdr-panes",
      ".claude/skills/product-tour": "extras/skills/product-tour",
      ".claude/commands/product-tour.md": "extras/prompts/product-tour.md",
      ".config/opencode/skills/product-tour": "extras/skills/product-tour",
      ".config/opencode/commands/product-tour.md": "extras/prompts/product-tour.md",
      ".grok/skills/product-tour": "extras/skills/product-tour",
      ".grok/commands/product-tour.md": "extras/prompts/product-tour.md",
      ".gemini/config/skills/product-tour": "extras/skills/product-tour",
    };
    const bootstrap = ".claude/CLAUDE.md";
    const core = [
      bootstrap, ".claude/commands/b-build.md", ".claude/skills/b-build",
      ".gemini/config/skills/b-build-hard", ".gemini/config/skills/b-commit",
    ];
    const dryRun = run("--dry-run");
    expect(dryRun.status, dryRun.text).toBe(0);
    expect(dryRun.text).toContain(join(home, bootstrap));
    expect(dryRun.text).not.toContain("product-tour");
    expect(dryRun.text).not.toContain("manage-herdr-panes");
    const preview = run("--dry-run", "--extras");
    expect(preview.status, preview.text).toBe(0);
    for (const [dest, src] of Object.entries(extras)) {
      expect(preview.text).toContain(`${join(home, dest)} → ${join(source, src)}`);
      expect(existsSync(join(home, dest))).toBe(false);
    }
    expect(existsSync(join(home, bootstrap))).toBe(false);

    const installed = run();
    expect(installed.status, installed.text).toBe(0);
    for (const dest of Object.keys(extras)) expect(existsSync(join(home, dest)), dest).toBe(false);
    const coreTargets = core.map((dest) => readlinkSync(join(home, dest)));
    const defaultVerify = run("--verify");
    expect(defaultVerify.status, defaultVerify.text).toBe(0);
    const missingVerify = run("--verify", "--extras");
    expect(missingVerify.status, missingVerify.text).toBe(1);
    expect(missingVerify.text).toContain(`${join(home, ".claude/commands/product-tour.md")} (not installed)`);
    expect(missingVerify.text).toContain("Re-run the installer with --extras");
    expect(existsSync(join(home, ".claude/commands/product-tour.md"))).toBe(false);

    const optedIn = run("--extras");
    expect(optedIn.status, optedIn.text).toBe(0);
    expect(optedIn.text).toContain("0 relinked");
    for (const [dest, src] of Object.entries(extras)) expect(readlinkSync(join(home, dest))).toBe(join(source, src));
    expect(existsSync(join(home, ".gemini/config/commands"))).toBe(false);
    expect(readdirSync(join(home, ".omp/agent"))).toEqual(["AGENTS.md"]);
    expect(readdirSync(join(home, ".pi/agent"))).toEqual(["AGENTS.md"]);
    expect(readdirSync(join(home, ".codex"))).toEqual(["AGENTS.md"]);

    const rerun = run("--extras");
    expect(rerun.status, rerun.text).toBe(0);
    expect(rerun.text).toContain("0 linked, 0 relinked");
    expect(core.map((dest) => readlinkSync(join(home, dest)))).toEqual(coreTargets);
    const verified = run("--verify", "--extras");
    expect(verified.status, verified.text).toBe(0);
    expect(verified.text).toContain("OK — every managed surface resolves to this checkout.");

    const command = join(home, ".claude/commands/product-tour.md");
    unlinkSync(command);
    symlinkSync(join(source, "prompts/b-build.md"), command);
    expect(run("--verify").status).toBe(0);
    const wrongTarget = run("--verify", "--extras");
    expect(wrongTarget.status, wrongTarget.text).toBe(1);
    expect(wrongTarget.text).toContain(`${command} (wrong-target`);
    expect(readlinkSync(command)).toBe(join(source, "prompts/b-build.md"));
    expect(wrongTarget.text).toContain("Re-run the installer with --extras");
    expect(run("--extras").status).toBe(0);
    expect(run("--verify", "--extras").status).toBe(0);
  });

  it.each([
    { path: "extras/prompts/product-tour.md", asDirectory: false },
    { path: "extras/skills/product-tour/SKILL.md", asDirectory: false },
    { path: "extras/prompts/product-tour.md", asDirectory: true },
    { path: "skills/manifest.json", asDirectory: false },
  ])("refuses a broken opted-in source: $path (directory: $asDirectory)", ({ path, asDirectory }) => {
    const { repo, home } = setupFixtures();
    writeExtrasFixture(repo, ["product-tour"], ["product-tour"]);
    const command = "extras/prompts/product-tour.md";
    const skill = "extras/skills/product-tour/SKILL.md";
    for (const asset of [command, skill]) {
      mkdirSync(dirname(join(repo, asset)), { recursive: true });
      writeFileSync(join(repo, asset), "# Fixture\n");
    }
    const run = runAt(repo, home);
    const installed = run("--extras", "--harness", "claude");
    expect(installed.status, installed.text).toBe(0);
    expect(readlinkSync(join(home, ".claude/commands/product-tour.md"))).toBe(join(repo, command));

    unlinkSync(join(repo, path));
    if (asDirectory) mkdirSync(join(repo, path));
    const verification = run("--extras", "--harness", "claude", "--verify");
    expect(verification.status, verification.text).toBe(1);
    expect(verification.text).toContain(join(repo, path));
    expect(verification.text).toContain("Restore the files in the selected source");
    expect(verification.text).toContain("re-run the installer with --extras");
    expect(run("--verify", "--harness", "claude").status).toBe(0);
    const bootstrap = join(home, ".claude/CLAUDE.md");
    unlinkSync(bootstrap);
    writeFileSync(bootstrap, "keep this local copy");
    const absent = join(home, ".claude/commands/b-build.md");
    unlinkSync(absent);
    for (const flags of [["--dry-run"], ["--force"]]) {
      const failed = run("--extras", "--harness", "claude", ...flags);
      expect(failed.status, failed.text).toBe(1);
      expect(failed.text).toContain(join(repo, path));
      expect(failed.text).toContain("Restore the files in the selected source");
      expect(failed.text).toContain("re-run the installer with --extras");
    }
    expect(readFileSync(bootstrap, "utf8")).toBe("keep this local copy");
    expect(existsSync(absent)).toBe(false);
    expect(readlinkSync(join(home, ".claude/commands/product-tour.md"))).toBe(join(repo, command));
  });

  it("limits opted-in preflight to supported surfaces and keeps core and aliases ahead of extras", () => {
    const { repo, home } = setupFixtures();
    const run = runAt(repo, home);
    expect(run("--extras", "--harness", "pi,omp,codex").status).toBe(0);
    expect(run("--verify", "--extras", "--harness", "pi,omp,codex").status).toBe(0);

    writeExtrasFixture(repo, ["b-build", "b-commit"], ["b-build", "no-command"]);
    const alias = join(repo, "plugins/buck-workflow/skills/b-commit");
    mkdirSync(alias, { recursive: true });
    writeFileSync(join(alias, "SKILL.md"), "# Alias\n");
    const installed = run("--extras", "--harness", "agy");
    expect(installed.status, installed.text).toBe(0);
    expect(readlinkSync(join(home, ".gemini/config/skills/b-build"))).toBe(join(repo, "skills/b-build"));
    expect(readlinkSync(join(home, ".gemini/config/skills/b-commit"))).toBe(alias);
    expect(run("--verify", "--extras", "--harness", "agy").status).toBe(0);

    writeExtrasFixture(repo, ["b-build"], ["b-build"]);
    const claude = run("--extras", "--harness", "claude");
    expect(claude.status, claude.text).toBe(0);
    expect(readlinkSync(join(home, ".claude/commands/b-build.md"))).toBe(join(repo, "prompts/b-build.md"));
    expect(run("--verify", "--extras", "--harness", "claude").status).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Packed package — bare-command discovery in an isolated login shell
// ---------------------------------------------------------------------------
describe("packed package discovery", () => {
  const PACK_ROOT = join("/tmp", "buck-workflow-pack-test-" + process.pid);
  const bunHome = join(PACK_ROOT, "bun-home");
  const bunGlobalBin = join(bunHome, "bin");

  beforeEach(() => mkdirSync(PACK_ROOT, { recursive: true }));
  afterEach(() => rmSync(PACK_ROOT, { recursive: true, force: true }));

  // Absolute path to the real bun binary: the fake-free shell PATH below must
  // contain bun's directory so the `#!/usr/bin/env bun` launcher can resolve it.
  const bunProbe = spawnSync("bun", ["--print", "process.execPath"], { encoding: "utf8" });
  const bunBinDir = bunProbe.status === 0 ? dirname(bunProbe.stdout.trim()) : "";

  const bunOk = spawnSync("bun", ["--version"], { encoding: "utf8" }).status === 0;
  const maybeIt = bunOk ? it : it.skip;

  maybeIt(
    "discovers and runs buck-workflow by bare name through bash -lc from an isolated BUN_INSTALL prefix",
    { timeout: 180_000 },
    () => {
      const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
      const isoHome = join(PACK_ROOT, "home");
      mkdirSync(join(isoHome, ".claude"), { recursive: true });
      const env = { ...process.env, HOME: isoHome, BUN_INSTALL: bunHome };

      // 1. Pack into the scratch root without running lifecycle scripts.
      const pack = spawnSync(
        "bun",
        ["pm", "pack", "--ignore-scripts", "--quiet", "--destination", PACK_ROOT],
        {
          cwd: repoRoot,
          encoding: "utf8",
          env,
        },
      );
      expect(pack.status).toBe(0);
      // `--quiet` prints one line: the tarball's path under --destination.
      const tgz = basename(pack.stdout.trim().split("\n").pop() ?? "");
      expect(tgz).toMatch(/^buck-workflow-.*\.tgz$/);
      const contents = spawnSync("tar", ["-tzf", join(PACK_ROOT, tgz)], { encoding: "utf8" });
      expect(contents.status, contents.stderr).toBe(0);
      expect(contents.stdout.split("\n")).toEqual(expect.arrayContaining([
        "package/skills/manifest.json",
        "package/extras/skills/manage-herdr-panes/SKILL.md",
        "package/extras/skills/product-tour/SKILL.md",
        "package/extras/prompts/product-tour.md",
      ]));

      // 2. Install into an isolated BUN_INSTALL prefix.
      const install = spawnSync(
        "bun",
        ["add", "--global", "--ignore-scripts", join(PACK_ROOT, tgz)],
        {
          cwd: PACK_ROOT,
          encoding: "utf8",
          env,
        },
      );
      expect(install.status, install.stderr).toBe(0);
      expect(existsSync(join(bunGlobalBin, "buck-workflow"))).toBe(true);

      // 3. Isolated HOME: one detectable harness + a login profile that
      //    deliberately puts the prefix's bin directory on PATH. No user
      //    dotfiles are touched; the workstation's permanent PATH is not used.
      writeFileSync(
        join(isoHome, ".bash_profile"),
        `export PATH="${bunGlobalBin}:$PATH"\n`,
      );

      // 4. Login shell must find the command by bare name and run it.
      const shell = spawnSync(
        "bash",
        ["-lc", "command -v buck-workflow && buck-workflow --list && buck-workflow --extras && buck-workflow --verify --extras"],
        {
          cwd: PACK_ROOT,
          encoding: "utf8",
          env: {
            HOME: isoHome,
            PATH: [bunGlobalBin, bunBinDir, "/usr/bin", "/bin"].join(":"),
          },
        },
      );
      expect(shell.status).toBe(0);
      expect(shell.stdout).toContain(join(bunGlobalBin, "buck-workflow"));
      expect(shell.stdout).toContain("Detected harnesses");
      expect(shell.stdout).toContain(
        join(bunHome, "install", "global", "node_modules", "buck-workflow"),
      );
      expect(shell.stdout).toContain("OK — every managed surface resolves to this checkout.");
      expect(readlinkSync(join(isoHome, ".claude/commands/product-tour.md"))).toBe(
        join(bunHome, "install/global/node_modules/buck-workflow/extras/prompts/product-tour.md"),
      );
    },
  );
});
