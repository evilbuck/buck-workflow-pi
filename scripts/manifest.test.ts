import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type Skill = {
  id: string;
  kind: string;
  stage: string;
  uses: string[];
  has_prompt: boolean;
  connectors: { required: string[]; optional: string[] };
  codex_plugin?: true;
};
type Prompt = { skill?: string; extension?: true };
type PromptCatalog = Record<string, Prompt>;

const root = fileURLToPath(new URL("../", import.meta.url));
const realRoot = realpathSync(root);
const at = (...parts: string[]) => join(root, ...parts);
const text = (path: string) => readFileSync(path, "utf8");
const manifest = JSON.parse(text(at("skills/manifest.json"))) as {
  skills: Skill[];
  extras: Skill[];
  prompts: PromptCatalog;
  extra_prompts: PromptCatalog;
  codex_only: Record<string, string>;
};
const all = [...manifest.skills, ...manifest.extras];
const ids = new Set(all.map(({ id }) => id));
const stages = ["intake", "plan", "build", "verify", "git", "docs", "ops", "voice"];
const connectorIds = ["code_host", "issue_tracker", "logs"];

const dirs = (path: string) => readdirSync(at(path), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() || entry.isSymbolicLink()).map(({ name }) => name).sort();
const markdownIds = (path: string) => readdirSync(at(path))
  .filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3)).sort();
const skillFile = (dir: string, id: string) => at(dir, id, "SKILL.md");

function checkSkill(skill: Skill): void {
  const { id, kind, stage, uses, connectors } = skill;
  expect(["atomic", "composite", "supporting"], id).toContain(kind);
  expect(stages, id).toContain(stage);
  expect(Array.isArray(uses), `${id}.uses`).toBe(true);
  expect(uses.filter((edge) => edge === id || !ids.has(edge)), `${id}.uses invalid targets`).toEqual([]);
  expect(new Set(uses).size, `${id}.uses duplicates`).toBe(uses.length);
  expect(Array.isArray(connectors.required), `${id}.connectors.required`).toBe(true);
  expect(Array.isArray(connectors.optional), `${id}.connectors.optional`).toBe(true);
  const declared = [...connectors.required, ...connectors.optional];
  expect(declared.filter((connector) => !connectorIds.includes(connector)), `${id}.connectors unknown`).toEqual([]);
  expect(new Set(declared).size, `${id}.connectors duplicate or both required and optional`).toBe(declared.length);
}

function promptSkillPaths(path: string): string[] {
  const refs = text(path).matchAll(/[^\s`"'()[\]{}<>]+\/SKILL\.md(?=$|[\s`"'()[\]{}<>,.;:!?])/g);
  const targets = new Set<string>();
  for (const [ref] of refs) {
    const base = ref.startsWith("../") ? dirname(path) : root;
    const location = `${base}/${ref}`;
    const label = `${relative(root, path)} → ${ref}`;
    expect(!isAbsolute(ref) && existsSync(location) && lstatSync(location).isFile(), `${label}: skill path must resolve to a file`).toBe(true);
    const target = resolve(base, ref);
    expect(realpathSync(location), `${label}: skill path must not redirect`).toBe(resolve(realRoot, relative(root, target)));
    targets.add(target);
  }
  return [...targets];
}

function checkPrompts(prefix: string, skills: Skill[], prompts: PromptCatalog): void {
  const promptDir = `${prefix}prompts`;
  const skillDir = `${prefix}skills`;
  const listedSkills = new Set(skills.map(({ id }) => id));
  const withPrompt = new Set(Object.values(prompts).map(({ skill }) => skill));
  expect(markdownIds(promptDir), promptDir).toEqual(Object.keys(prompts).sort());
  for (const { id, has_prompt } of skills) expect(has_prompt, `${id}.has_prompt`).toBe(withPrompt.has(id));
  for (const [id, { skill, extension }] of Object.entries(prompts)) {
    const path = at(promptDir, `${id}.md`);
    if (skill === undefined) {
      expect(extension, `${id} must target a skill or registered extension`).toBe(true);
    } else {
      expect(listedSkills.has(skill), `${id} → ${skill}`).toBe(true);
    }
    expect(promptSkillPaths(path), id).toEqual(skill === undefined ? [] : [skillFile(skillDir, skill)]);
  }
}

function portableEntries(tree: string, dir: string) {
  return readdirSync(at(tree, dir), { withFileTypes: true }).filter(({ name }) =>
    !name.startsWith(".") && name !== "__pycache__" &&
    !/(?:\.test\.[cm]?[jt]s|\/test_[^/]+\.py)$/.test(join(dir, name)) &&
    // This setup helper is not part of the self-contained Codex runtime.
    join(dir, name) !== "_shared/scripts/ensure-context-store.ts");
}

function checkCodexAssets(bundle: string, dir: string): void {
  const bundled = new Map(portableEntries(bundle, dir).map((entry) => [entry.name, entry]));
  for (const entry of portableEntries("skills", dir)) {
    const path = join(dir, entry.name);
    const actual = bundled.get(entry.name);
    bundled.delete(entry.name);
    const label = `${bundle}/${path}`;
    if (entry.isDirectory()) {
      expect(actual?.isDirectory(), `${label}: missing directory`).toBe(true);
      checkCodexAssets(bundle, path);
      continue;
    }
    expect(actual?.isFile(), `${label}: missing portable asset or not a regular file`).toBe(true);
    // Storage bytes are synchronized separately by scripts/sync-storage-bundle.ts.
    if (path.startsWith("_shared/storage/") || path === "_shared/scripts/storage-migration-cli.ts") continue;
    expect(readFileSync(at(bundle, path)).equals(readFileSync(at("skills", path))), `${label}: differs from skills/${path}`).toBe(true);
  }
  expect([...bundled.keys()].map((name) => `${bundle}/${join(dir, name)}`), "unexpected bundled portable assets").toEqual([]);
}

describe("skill manifest parity", () => {
  it.each([["skills", manifest.skills], ["extras/skills", manifest.extras]] as const)(
    "registers exactly the flat skill directories under %s", (dir, skills) => {
      expect(skills.map(({ id }) => id).sort()).toEqual(dirs(dir));
      for (const { id } of skills) expect(existsSync(skillFile(dir, id)), id).toBe(true);
    },
  );

  it("keeps the tiers disjoint and validates taxonomy, uses and connector edges", () => {
    expect(manifest.extras.map(({ id }) => id).filter((id) => manifest.skills.some((s) => s.id === id))).toEqual([]);
    expect(all.filter(({ kind }) => kind === "supporting").map(({ id }) => id)).toEqual(["_shared"]);
    for (const skill of all) checkSkill(skill);
  });

  it.each([
    ["b-pr", ["code_host"], []],
    ["fix-pr", ["code_host"], ["issue_tracker"]],
    ["b-triage", ["issue_tracker"], ["code_host"]],
    ["b-backlog", [], ["issue_tracker"]],
    ["b-qa", [], ["issue_tracker", "code_host"]],
    ["b-walk-ui", [], ["code_host"]],
  ] as const)("declares the active connector paths for %s", (id, required, optional) => {
    expect(manifest.skills.find((skill) => skill.id === id)?.connectors).toEqual({ required, optional });
  });

  it("declares uses edges for local assets linked from other skill entrypoints", () => {
    for (const [dir, skills] of [["skills", manifest.skills], ["extras/skills", manifest.extras]] as const) {
      for (const { id, uses } of skills) {
        const refs = text(skillFile(dir, id)).matchAll(/\]\(\.\.\/([\w-]+)\//g);
        for (const [, target] of refs) {
          if (ids.has(target) && target !== id) expect(uses, `${id} → ${target}`).toContain(target);
        }
      }
    }
  });

  it.each([
    // b-review: subject resolution, proof, guardrails and the standards axis.
    ["b-review", "_shared"],
    ["b-review", "b-proof-of-done"],
    ["b-review", "b-guardrails-check"],
    ["b-review", "code-review"],
    ["b-review", "code-smells"],
    // code-smells: runs the optional visual synopsis before the handoff.
    ["code-smells", "b-blueprint"],
    // voice filters and simplicity court.
    ["b-pr", "teach-me"],
    ["b-diagnose", "plain-english"],
    ["code-review", "review-simplicity"],
    ["teach-me", "_shared"],
    ["plain-english", "_shared"],
    ["review-simplicity", "_shared"],
    ["review-simplicity", "b-proof-of-done"],
    // live visual QA wiring.
    ["b-proof-of-done", "b-qa"],
    ["b-pr", "b-walk-ui"],
    ["b-walk-ui", "_shared"],
    ["b-walk-ui", "b-qa"],
    ["b-qa", "_shared"],
    ["b-qa", "b-proof-of-done"],
  ])("declares the direct uses edge %s → %s", (id, target) => {
    expect(manifest.skills.find((skill) => skill.id === id)?.uses ?? []).toContain(target);
  });

  it("matches prompt targets and the core command symlink mirror, without exposing extras by default", () => {
    checkPrompts("", manifest.skills, manifest.prompts);
    checkPrompts("extras/", manifest.extras, manifest.extra_prompts);
    const commandIds = Object.keys(manifest.prompts).sort();
    expect(readdirSync(at("commands")).sort()).toEqual(commandIds.map((id) => `${id}.md`).sort());
    for (const id of commandIds) {
      const path = at("commands", `${id}.md`);
      expect(lstatSync(path).isSymbolicLink(), id).toBe(true);
      expect(realpathSync(path), id).toBe(realpathSync(at("prompts", `${id}.md`)));
    }
    expect(Object.keys(manifest.extra_prompts).filter((id) => id in manifest.prompts)).toEqual([]);
    const pkg = JSON.parse(text(at("package.json")));
    expect(pkg.pi).toMatchObject({ skills: ["./skills"], prompts: ["./prompts"] });
    expect(pkg.omp).toMatchObject({ skills: ["./skills"], commands: ["./commands"] });
  });

  it.each(["pi", "omp"] as const)("matches the commands actually registered by %s", async (host) => {
    const pkg = JSON.parse(text(at("package.json")));
    const commands = new Set<string>();
    // Load the actual package-declared entrypoints so a renamed or unwired command fails parity.
    for (const entry of pkg[host].extensions as string[]) {
      const { default: wire } = await import(at(entry));
      wire({ registerCommand: (id: string) => commands.add(id), registerTool() {}, on() {} });
    }
    const prompts = { ...manifest.prompts, ...manifest.extra_prompts };
    expect([...commands].filter((id) => id in prompts).sort()).toEqual(
      Object.keys(prompts).filter((id) => prompts[id].extension === true).sort(),
    );
  });

  it("matches the intentional Codex subset, portable assets and plugin-only aliases", () => {
    const bundle = "plugins/buck-workflow/skills";
    const copies = manifest.skills.filter(({ codex_plugin }) => codex_plugin).map(({ id }) => id);
    expect(manifest.extras.filter(({ codex_plugin }) => codex_plugin)).toEqual([]);
    expect(dirs(bundle)).toEqual([...copies, ...Object.keys(manifest.codex_only)].sort());
    for (const id of copies) {
      expect(lstatSync(at(bundle, id)).isDirectory(), id).toBe(true);
      checkCodexAssets(bundle, id);
    }
    for (const [id, target] of Object.entries(manifest.codex_only)) {
      expect(ids.has(id), `${id} is not plugin-only`).toBe(false);
      expect(copies, `${id} → ${target}`).toContain(target);
      expect(lstatSync(at(bundle, id)).isDirectory(), id).toBe(true);
      expect(text(skillFile(bundle, id)), id).toContain(`\`${target}\``);
    }
  });
});
