import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { KeybindingsManager, TUI_KEYBINDINGS } from "@mariozechner/pi-tui";
import { BUCK_STAGE_KEYS, parseBuckModels } from "../omp-models.js";
import type { ModelPickerHost, ProfileEditorOutcome, ProfileEditorRunInput, ProfileEditorState } from "./model-picker.js";
import { loadPiPickerTui } from "./pi-tui.js";
import { wireBuckModels } from "./index.js";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "buck-models-command-"));
  dirs.push(dir);
  return dir;
}

interface CommandSpec {
  description: string;
  handler: (args: string, ctx: unknown) => Promise<void>;
}

type EditorEntry = ProfileEditorOutcome | ((input: ProfileEditorRunInput) => ProfileEditorOutcome | null) | null;

function registeredHandler(api: ExtensionAPI): (args: string, ctx: unknown) => Promise<void> {
  // api is a vi.fn() test double; its mock surface is not part of ExtensionAPI.
  const mocked = api as unknown as { registerCommand: { mock: { calls: Array<[string, CommandSpec]> } } };
  return mocked.registerCommand.mock.calls[0]![1].handler;
}

function submitEdits(edit: (state: ProfileEditorState) => void): (input: ProfileEditorRunInput) => ProfileEditorOutcome {
  return (input) => {
    edit(input.state);
    return { kind: "submit", drafts: input.state.drafts };
  };
}

function commandHarness(opts: {
  selects: string[];
  inputs?: string[];
  confirms?: boolean[];
  available?: string[];
  editor?: EditorEntry[];
}) {
  const commands = new Map<string, CommandSpec>();
  const select = vi.fn(async (_prompt: string, _items: string[]) => opts.selects.shift());
  const input = vi.fn(async (_prompt: string, _placeholder?: string) => opts.inputs?.shift());
  const confirm = vi.fn(async (_title: string, _message: string) => opts.confirms?.shift() ?? false);
  const notify = vi.fn();
  const editorInputs: ProfileEditorRunInput[] = [];
  const runProfileEditor = vi.fn(async (runInput: ProfileEditorRunInput): Promise<ProfileEditorOutcome | null> => {
    editorInputs.push(runInput);
    const next = opts.editor?.shift() ?? null;
    return typeof next === "function" ? next(runInput) : next;
  });
  const api = {
    registerCommand: vi.fn((name: string, spec: CommandSpec) => {
      commands.set(name, spec);
    }),
  } as unknown as ExtensionAPI;
  wireBuckModels(api, { runProfileEditor });
  const ctx = {
    cwd: "",
    hasUI: true,
    ui: { select, input, confirm, notify },
    modelRegistry: {
      getAvailable: () => (opts.available ?? []).map((id) => {
        const slash = id.indexOf("/");
        return { provider: id.slice(0, slash), id: id.slice(slash + 1) };
      }),
    },
  };
  return { command: commands.get("buck-models")!, ctx, select, input, confirm, notify, runProfileEditor, editorInputs };
}

function stageIds(scope: "project" | "global"): string[][] {
  return BUCK_STAGE_KEYS.map((stage) => [`${scope}/${stage}`]);
}


describe("/buck-models", () => {
  it("honors Pi terminal rows and configured raw cancel keys in the default editor", async () => {
    const registerCommand = vi.fn();
    wireBuckModels({ registerCommand } as unknown as ExtensionAPI, { loadPickerTui: loadPiPickerTui });
    const cwd = tempDir();
    const h = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Create a new profile"],
      inputs: ["work"],
    });
    const theme = { fg: (_color: string, text: string) => text, bold: (text: string) => text };
    const keys = new KeybindingsManager(TUI_KEYBINDINGS, { "tui.select.cancel": "ctrl+x" });
    const terminal = { rows: 8 };
    let small: string[] = [];
    let large: string[] = [];
    const custom: NonNullable<ModelPickerHost["custom"]> = (factory) => new Promise((done, reject) => {
      let cancelled = false;
      Promise.resolve(factory({ terminal, requestRender() {} }, theme, keys, (outcome) => {
        cancelled = true;
        done(outcome);
      })).then((editor) => {
        small = editor.render(80);
        terminal.rows = 24;
        large = editor.render(80);
        editor.handleInput("g");
        expect(editor.render(80).join("\n")).toContain("filter: g");
        editor.handleInput("\x18");
        if (!cancelled) throw new Error("The configured Pi cancel key did not close the picker");
      }).catch(reject);
    });

    await registeredHandler({ registerCommand } as unknown as ExtensionAPI)("", {
      ...h.ctx, cwd, ui: { ...h.ctx.ui, custom },
    });
    expect(small.join("\n")).toContain("Resize to at least");
    expect(large.join("\n")).toContain("CATALOG");
    expect(h.confirm).not.toHaveBeenCalled();
    expect(existsSync(join(cwd, ".omp", "config.yml"))).toBe(false);
  });

  it("creates and activates a project profile across all twelve stages while preserving unrelated YAML", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    writeFileSync(join(cwd, ".omp", "config.yml"), "theme: dark\ncustom:\n  keep: yes\n");
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Create a new profile"],
      inputs: ["work"],
      confirms: [true, true],
      available: ["project/build"],
      editor: [submitEdits((state) => {
        for (const key of BUCK_STAGE_KEYS) {
          state.drafts[key].ids = [`project/${key}`];
          state.drafts[key].thinking = "medium";
        }
      })],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    const saved = readFileSync(join(cwd, ".omp", "config.yml"), "utf8");
    const parsed = parseBuckModels(saved);
    expect(parsed.active).toBe("work");
    expect(Object.keys(parsed.profiles.work?.stages ?? {})).toEqual(BUCK_STAGE_KEYS);
    expect(parsed.profiles.work?.stages.build).toEqual({
      thinking: "medium",
      models: [{ id: "project/build" }],
    });
    expect(saved).toContain("theme: dark");
    expect(saved).toContain("keep: yes");
    expect(harness.notify).toHaveBeenCalledWith(expect.stringMatching(/unavailable/i), "warning");
    expect(harness.notify).toHaveBeenLastCalledWith(expect.stringContaining("Saved project profile"), "info");
  });

  it("writes the same editable profile contract to user-global scope with per-stage thinking", async () => {
    const cwd = tempDir();
    const agentDir = join(tempDir(), "agent");
    mkdirSync(agentDir, { recursive: true });
    writeFileSync(join(agentDir, "config.yml"), "theme: light\n");
    const previous = process.env.OMP_AGENT_DIR;
    process.env.OMP_AGENT_DIR = agentDir;
    try {
      const harness = commandHarness({
        selects: ["User-global (~/.omp/agent/config.yml)", "Create or edit a profile", "Create a new profile"],
        inputs: ["portable"],
        confirms: [true, true],
        available: stageIds("global").flat(),
        editor: [submitEdits((state) => {
          for (const key of BUCK_STAGE_KEYS) {
            state.drafts[key].ids = [`global/${key}`];
            state.drafts[key].thinking = key === "brainstorm-plan" ? "off" : "high";
          }
        })],
      });
      harness.ctx.cwd = cwd;

      await harness.command.handler("", harness.ctx);

      const saved = readFileSync(join(agentDir, "config.yml"), "utf8");
      const parsed = parseBuckModels(saved);
      expect(parsed.active).toBe("portable");
      expect(parsed.profiles.portable?.stages["brainstorm-plan"]).toEqual({
        thinking: "off",
        models: [{ id: "global/brainstorm-plan" }],
      });
      expect(parsed.profiles.portable?.stages.present?.thinking).toBe("high");
      expect(saved).toContain("theme: light");
      expect(harness.notify).not.toHaveBeenCalledWith(expect.anything(), "warning");
    } finally {
      if (previous === undefined) delete process.env.OMP_AGENT_DIR;
      else process.env.OMP_AGENT_DIR = previous;
    }
  });

  it("switches the active profile without rewriting its stage lists", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    writeFileSync(join(cwd, ".omp", "config.yml"), [
      "unrelated: keep",
      "buckModels:",
      "  active: old",
      "  profiles:",
      "    old:",
      "      build:",
      "        models: [{ id: provider/old }]",
      "    next:",
      "      review:",
      "        thinking: low",
      "        models: [{ id: provider/next }]",
      "",
    ].join("\n"));
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Activate a profile", "next"],
      confirms: [true],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    expect(harness.runProfileEditor).not.toHaveBeenCalled();
    const saved = readFileSync(join(cwd, ".omp", "config.yml"), "utf8");
    const parsed = parseBuckModels(saved);
    expect(parsed.active).toBe("next");
    expect(parsed.profiles.old?.stages.build?.models).toEqual([{ id: "provider/old" }]);
    expect(parsed.profiles.next?.stages.review).toEqual({
      thinking: "low",
      models: [{ id: "provider/next" }],
    });
    expect(harness.notify).toHaveBeenCalledWith(
      "Unavailable model ids will still be saved: provider/next",
      "warning",
    );
    expect(saved).toContain("unrelated: keep");
  });

  it("preserves existing rows and thinking unless the engineer explicitly replaces a stage", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, [
      "buckModels:",
      "  active: work",
      "  profiles:",
      "    work:",
      "      build:",
      "        thinking: high",
      "        models: [{ id: provider/original, note: original note }]",
      "      review:",
      "        thinking: low",
      "        models: [{ id: provider/reviewer, note: keep me }]",
      "",
    ].join("\n"));
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work"],
      confirms: [false, true],
      available: ["provider/replacement"],
      editor: [submitEdits((state) => {
        state.drafts.build.ids = ["provider/replacement"];
      })],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    const parsed = parseBuckModels(readFileSync(projectPath, "utf8"));
    expect(parsed.profiles.work?.stages.build).toEqual({
      thinking: "high",
      models: [{ id: "provider/replacement" }],
    });
    expect(parsed.profiles.work?.stages.review).toEqual({
      thinking: "low",
      models: [{ id: "provider/reviewer", note: "keep me" }],
    });
    expect(harness.notify).toHaveBeenCalledWith(
      "Unavailable model ids will still be saved: provider/reviewer",
      "warning",
    );
  });

  it("omits unchanged stage drafts so saved notes and thinking survive", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, [
      "buckModels:",
      "  profiles:",
      "    work:",
      "      build:",
      "        models: [{ id: provider/original, note: 'fast, cheap' }]",
      "",
    ].join("\n"));
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work"],
      confirms: [false, true],
      available: ["provider/original"],
      editor: [submitEdits(() => {})],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    const parsed = parseBuckModels(readFileSync(projectPath, "utf8"));
    expect(parsed.profiles.work?.stages.build).toEqual({
      thinking: "off",
      models: [{ id: "provider/original", note: "fast, cheap" }],
    });
    expect(harness.input).not.toHaveBeenCalled();
  });

  it("keeps saved notes and order for retained ids and appends new ids when a stage changes", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, [
      "buckModels:",
      "  profiles:",
      "    work:",
      "      build:",
      "        models: [{ id: provider/original, note: 'fast, cheap' }]",
      "",
    ].join("\n"));
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work"],
      confirms: [false, true],
      available: ["provider/original", "provider/new"],
      editor: [submitEdits((state) => {
        state.drafts.build.ids = ["provider/original", "provider/new"];
      })],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    const parsed = parseBuckModels(readFileSync(projectPath, "utf8"));
    expect(parsed.profiles.work?.stages.build).toEqual({
      thinking: "off",
      models: [{ id: "provider/original", note: "fast, cheap" }, { id: "provider/new" }],
    });
  });

  it("edits a profile whose name matches the create action label", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, [
      "buckModels:",
      "  profiles:",
      "    Create a new profile:",
      "      build:",
      "        models: [{ id: provider/original }]",
      "",
    ].join("\n"));
    const harness = commandHarness({
      selects: [
        "Project (.omp/config.yml)",
        "Create or edit a profile",
        "Edit profile: Create a new profile",
      ],
      confirms: [false, true],
      available: ["provider/replacement"],
      editor: [submitEdits((state) => {
        state.drafts.build.ids = ["provider/replacement"];
      })],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    const parsed = parseBuckModels(readFileSync(projectPath, "utf8"));
    expect(parsed.profiles["Create a new profile"]?.stages.build?.models).toEqual([
      { id: "provider/replacement" },
    ]);
    expect(parsed.profiles["Edit profile: Create a new profile"]).toBeUndefined();
  });

  it("refuses a new profile name that collides with picker labels", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, "buckModels:\n  profiles: {}\n");
    const harness = commandHarness({
      selects: [
        "Project (.omp/config.yml)",
        "Create or edit a profile",
        "Create a new profile",
      ],
      inputs: ["Edit profile: foo"],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    expect(harness.notify).toHaveBeenCalledWith(expect.stringContaining("collides"), "error");
    expect(parseBuckModels(readFileSync(projectPath, "utf8")).profiles).toEqual({});
  });

  it("shows user-global fallthrough and performs no write when stage editing is cancelled", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    const original = "buckModels:\n  active: work\n  profiles:\n    work: {}\n";
    writeFileSync(projectPath, original);
    const agentDir = join(tempDir(), "agent");
    mkdirSync(agentDir, { recursive: true });
    writeFileSync(join(agentDir, "config.yml"), [
      "buckModels:",
      "  active: work",
      "  profiles:",
      "    work:",
      "      brainstorm-plan:",
      "        models: [{ id: provider/global }]",
      "",
    ].join("\n"));
    const previous = process.env.OMP_AGENT_DIR;
    process.env.OMP_AGENT_DIR = agentDir;
    try {
      const harness = commandHarness({
        selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work"],
        inputs: [],
        editor: [{ kind: "cancel" }],
      });
      harness.ctx.cwd = cwd;

      await harness.command.handler("", harness.ctx);

      expect(harness.editorInputs[0].ownerships["brainstorm-plan"]).toBe("user-global fallthrough");
      expect(harness.editorInputs[0].baselines["brainstorm-plan"]).toEqual({
        models: [{ id: "provider/global" }],
        thinking: "off",
      });
      expect(harness.input).not.toHaveBeenCalled();
      expect(readFileSync(projectPath, "utf8")).toBe(original);
      expect(harness.confirm).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.OMP_AGENT_DIR;
      else process.env.OMP_AGENT_DIR = previous;
    }
  });

  it("leaves user-global fallthrough stages unwritten when their drafts are unchanged", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, "buckModels:\n  profiles:\n    work:\n      build:\n        models: [{ id: provider/local }]\n");
    const agentDir = join(tempDir(), "agent");
    mkdirSync(agentDir, { recursive: true });
    const globalPath = join(agentDir, "config.yml");
    writeFileSync(globalPath, [
      "buckModels:",
      "  profiles:",
      "    work:",
      "      review:",
      "        thinking: low",
      "        models: [{ id: provider/global }]",
      "",
    ].join("\n"));
    const previous = process.env.OMP_AGENT_DIR;
    process.env.OMP_AGENT_DIR = agentDir;
    try {
      const harness = commandHarness({
        selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work"],
        confirms: [false, true],
        available: ["provider/local", "provider/local2"],
        editor: [submitEdits((state) => {
          state.drafts.build.ids = ["provider/local2"];
        })],
      });
      harness.ctx.cwd = cwd;

      await harness.command.handler("", harness.ctx);

      const parsed = parseBuckModels(readFileSync(projectPath, "utf8"));
      expect(Object.keys(parsed.profiles.work?.stages ?? {})).toEqual(["build"]);
      expect(parsed.profiles.work?.stages.build).toEqual({
        thinking: "off",
        models: [{ id: "provider/local2" }],
      });
      expect(parsed.profiles.work?.stages.review).toBeUndefined();
      expect(parseBuckModels(readFileSync(globalPath, "utf8")).profiles.work?.stages.review).toEqual({
        thinking: "low",
        models: [{ id: "provider/global" }],
      });
    } finally {
      if (previous === undefined) delete process.env.OMP_AGENT_DIR;
      else process.env.OMP_AGENT_DIR = previous;
    }
  });

  it("writes an explicit empty models override when a populated stage is cleared", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, "buckModels:\n  profiles:\n    work:\n      build:\n        models: [{ id: provider/local }]\n");
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work"],
      confirms: [false, true],
      available: ["provider/local"],
      editor: [submitEdits((state) => {
        state.drafts.build.ids = [];
      })],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    const parsed = parseBuckModels(readFileSync(projectPath, "utf8"));
    expect(parsed.profiles.work?.stages.build).toEqual({ thinking: "off", models: [] });
  });

  it("performs no write when the final save confirmation is rejected", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    const original = "buckModels:\n  profiles:\n    work:\n      build:\n        models: [{ id: provider/local }]\n";
    writeFileSync(projectPath, original);
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work"],
      confirms: [true, false],
      available: ["provider/local", "provider/new"],
      editor: [submitEdits((state) => {
        state.drafts.build.ids = ["provider/new"];
      })],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    expect(harness.runProfileEditor).toHaveBeenCalledTimes(1);
    expect(readFileSync(projectPath, "utf8")).toBe(original);
    expect(harness.notify).not.toHaveBeenCalledWith(expect.stringContaining("Saved"), "info");
  });

  it("applies a chosen thinking level to the resumed editor state and the written stage", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, [
      "buckModels:",
      "  profiles:",
      "    work:",
      "      build:",
      "        thinking: low",
      "        models: [{ id: provider/original }]",
      "",
    ].join("\n"));
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work", "high"],
      confirms: [false, true],
      available: ["provider/original", "provider/new"],
      editor: [
        (input) => {
          input.state.views.build.query = "ne";
          input.state.views.build.catalogCursor = 1;
          return { kind: "thinking-request", stage: "build", resume: input.state };
        },
        submitEdits((state) => {
          state.drafts.build.ids = ["provider/original", "provider/new"];
        }),
      ],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    expect(harness.select).toHaveBeenCalledWith(
      "Thinking for build",
      ["Keep current (low)", "off (omit)", "minimal", "low", "medium", "high", "xhigh"],
    );
    expect(harness.editorInputs).toHaveLength(2);
    expect(harness.editorInputs[1].state.drafts.build.thinking).toBe("high");
    expect(harness.editorInputs[1].state.views.build.query).toBe("ne");
    expect(harness.editorInputs[1].state.views.build.catalogCursor).toBe(1);
    const parsed = parseBuckModels(readFileSync(projectPath, "utf8"));
    expect(parsed.profiles.work?.stages.build).toEqual({
      thinking: "high",
      models: [{ id: "provider/original" }, { id: "provider/new" }],
    });
  });

  it("resumes the editor unchanged and continues when the thinking prompt is cancelled", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".omp"), { recursive: true });
    const projectPath = join(cwd, ".omp", "config.yml");
    writeFileSync(projectPath, [
      "buckModels:",
      "  profiles:",
      "    work:",
      "      build:",
      "        thinking: low",
      "        models: [{ id: provider/original }]",
      "",
    ].join("\n"));
    const harness = commandHarness({
      selects: ["Project (.omp/config.yml)", "Create or edit a profile", "Edit profile: work"],
      confirms: [false, true],
      available: ["provider/new"],
      editor: [
        (input) => {
          input.state.drafts.build.thinking = "high";
          input.state.views.build.query = "orig";
          return { kind: "thinking-request", stage: "build", resume: input.state };
        },
        submitEdits((state) => {
          state.drafts.build.ids = ["provider/new"];
        }),
      ],
    });
    harness.ctx.cwd = cwd;

    await harness.command.handler("", harness.ctx);

    expect(harness.editorInputs).toHaveLength(2);
    expect(harness.editorInputs[1].state.drafts.build.thinking).toBe("high");
    expect(harness.editorInputs[1].state.views.build.query).toBe("orig");
    const parsed = parseBuckModels(readFileSync(projectPath, "utf8"));
    expect(parsed.profiles.work?.stages.build).toEqual({
      thinking: "high",
      models: [{ id: "provider/new" }],
    });
  });

  describe("--doctor", () => {
    it("reads both project and user-global configs against the live registry, marks the active, and never prompts or writes", async () => {
      const previous = process.env.OMP_AGENT_DIR;
      try {
        const cwd = tempDir();
        mkdirSync(join(cwd, ".omp"), { recursive: true });
        const projectPath = join(cwd, ".omp", "config.yml");
        const projectText = [
          "buckModels:",
          "  active: work",
          "  profiles:",
          "    work:",
          "      build:",
          "        models: [{ id: provider/here }]",
          "",
        ].join("\n");
        writeFileSync(projectPath, projectText);
        const projectBefore = readFileSync(projectPath, "utf8");
        const agentDir = join(tempDir(), "agent");
        mkdirSync(agentDir, { recursive: true });
        const globalPath = join(agentDir, "config.yml");
        const globalText = [
          "buckModels:",
          "  profiles:",
          "    shared:",
          "      review:",
          "        models: [{ id: provider/here }, { id: provider/here }]",
          "",
        ].join("\n");
        writeFileSync(globalPath, globalText);
        const globalBefore = readFileSync(globalPath, "utf8");
        process.env.OMP_AGENT_DIR = agentDir;
        const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
        const notify = vi.fn();
        const select = vi.fn();
        const input = vi.fn();
        const confirm = vi.fn();
        wireBuckModels(api);
        const ctx = {
          cwd,
          hasUI: true,
          ui: { select, input, confirm, notify },
          modelRegistry: { getAvailable: () => [{ provider: "provider", id: "here" }] },
        };
        await registeredHandler(api)("--doctor", ctx);

        expect(notify).toHaveBeenCalledTimes(1);
        const [message, level] = notify.mock.calls[0]!;
        expect(level).toBe("info");
        expect(message).toMatch(/INFO: 3 configured occurrence\(s\), 1 unique id\(s\), 0 unavailable\./);
        expect(message).toContain("Active: work (project)");
        expect(message).toContain("[project] work *active*");
        expect(message).toContain("provider/here [ok]");
        expect(select).not.toHaveBeenCalled();
        expect(input).not.toHaveBeenCalled();
        expect(confirm).not.toHaveBeenCalled();
        expect(readFileSync(projectPath, "utf8")).toBe(projectBefore);
        expect(readFileSync(globalPath, "utf8")).toBe(globalBefore);
      } finally {
        if (previous === undefined) delete process.env.OMP_AGENT_DIR;
        else process.env.OMP_AGENT_DIR = previous;
      }
    });

    it("treats missing config files as an empty inventory with info severity", async () => {
      const previous = process.env.OMP_AGENT_DIR;
      try {
        const cwd = tempDir();
        const agentDir = join(tempDir(), "agent-empty");
        process.env.OMP_AGENT_DIR = agentDir;
        const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
        const notify = vi.fn();
        wireBuckModels(api);
        const ctx = {
          cwd,
          hasUI: true,
          ui: { select: vi.fn(), input: vi.fn(), confirm: vi.fn(), notify },
          modelRegistry: { getAvailable: () => [{ provider: "provider", id: "here" }] },
        };
        await registeredHandler(api)("--doctor", ctx);

        expect(notify).toHaveBeenCalledTimes(1);
        const [message, level] = notify.mock.calls[0]!;
        expect(level).toBe("info");
        expect(message).toContain("No configured Buck model profiles.");
      } finally {
        if (previous === undefined) delete process.env.OMP_AGENT_DIR;
        else process.env.OMP_AGENT_DIR = previous;
      }
    });

    it("reports an error severity when the registry is absent", async () => {
      const cwd = tempDir();
      mkdirSync(join(cwd, ".omp"), { recursive: true });
      writeFileSync(join(cwd, ".omp", "config.yml"), [
        "buckModels:",
        "  active: work",
        "  profiles:",
        "    work:",
        "      build:",
        "        models: [{ id: provider/here }]",
        "",
      ].join("\n"));
      const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
      const notify = vi.fn();
      wireBuckModels(api);
      const ctx = {
        cwd,
        hasUI: true,
        ui: { select: vi.fn(), input: vi.fn(), confirm: vi.fn(), notify },
        modelRegistry: undefined,
      };
      await registeredHandler(api)("--doctor", ctx);

      expect(notify).toHaveBeenCalledTimes(1);
      const [message, level] = notify.mock.calls[0]!;
      expect(level).toBe("error");
      expect(message).toContain("Model registry unavailable");
    });

    it("reports an error severity when a config file is invalid YAML", async () => {
      const previous = process.env.OMP_AGENT_DIR;
      try {
        const cwd = tempDir();
        mkdirSync(join(cwd, ".omp"), { recursive: true });
        writeFileSync(join(cwd, ".omp", "config.yml"), "buckModels:\n  profiles: { unterminated: [\n");
        const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
        const notify = vi.fn();
        wireBuckModels(api);
        const ctx = {
          cwd,
          hasUI: true,
          ui: { select: vi.fn(), input: vi.fn(), confirm: vi.fn(), notify },
          modelRegistry: { getAvailable: () => [{ provider: "provider", id: "here" }] },
        };
        await registeredHandler(api)("--doctor", ctx);

        expect(notify).toHaveBeenCalledTimes(1);
        const [message, level] = notify.mock.calls[0]!;
        expect(level).toBe("error");
        expect(message).toMatch(/not valid YAML/);
      } finally {
        if (previous === undefined) delete process.env.OMP_AGENT_DIR;
        else process.env.OMP_AGENT_DIR = previous;
      }
    });

    it("classifies from the single captured read even when the file vanishes afterwards", async () => {
      const previous = process.env.OMP_AGENT_DIR;
      try {
        const cwd = tempDir();
        const agentDir = join(tempDir(), "agent-vanish");
        process.env.OMP_AGENT_DIR = agentDir;
        const projectPath = join(cwd, ".omp", "config.yml");
        const projectText = [
          "buckModels:",
          "  profiles:",
          "    work:",
          "      build:",
          "        models: [{ id: provider/gone }]",
          "",
        ].join("\n");
        const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
        const notify = vi.fn();
        let reads = 0;
        wireBuckModels(api, {
          readText: (path: string) => {
            reads += 1;
            if (!existsSync(path)) return "";
            const text = readFileSync(path, "utf8");
            rmSync(path); // simulate the file disappearing between reads
            return text;
          },
        });
        mkdirSync(join(cwd, ".omp"), { recursive: true });
        writeFileSync(projectPath, projectText);
        const ctx = {
          cwd,
          hasUI: true,
          ui: { select: vi.fn(), input: vi.fn(), confirm: vi.fn(), notify },
          modelRegistry: { getAvailable: () => [{ provider: "provider", id: "here" }] },
        };
        await registeredHandler(api)("--doctor", ctx);

        expect(reads).toBe(2); // one read per scope, never a reopen
        expect(notify).toHaveBeenCalledTimes(1);
        const [message, level] = notify.mock.calls[0]!;
        expect(message).toMatch(/1 configured occurrence\(s\)/);
        expect(message).toContain("provider/gone [MISSING]");
      } finally {
        if (previous === undefined) delete process.env.OMP_AGENT_DIR;
        else process.env.OMP_AGENT_DIR = previous;
      }
    });

    it("reports an error severity when a config file cannot be read", async () => {
      const previous = process.env.OMP_AGENT_DIR;
      try {
        const cwd = tempDir();
        // A directory at the config path makes readFileSync throw.
        mkdirSync(join(cwd, ".omp", "config.yml"), { recursive: true });
        const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
        const notify = vi.fn();
        wireBuckModels(api);
        const ctx = {
          cwd,
          hasUI: true,
          ui: { select: vi.fn(), input: vi.fn(), confirm: vi.fn(), notify },
          modelRegistry: { getAvailable: () => [{ provider: "provider", id: "here" }] },
        };
        await registeredHandler(api)("--doctor", ctx);

        expect(notify).toHaveBeenCalledTimes(1);
        const [message, level] = notify.mock.calls[0]!;
        expect(level).toBe("error");
        expect(message).toMatch(/could not be read/);
      } finally {
        if (previous === undefined) delete process.env.OMP_AGENT_DIR;
        else process.env.OMP_AGENT_DIR = previous;
      }
    });

    it("reports an error severity when the registry throws instead of a false healthy report", async () => {
      const cwd = tempDir();
      mkdirSync(join(cwd, ".omp"), { recursive: true });
      writeFileSync(join(cwd, ".omp", "config.yml"), [
        "buckModels:",
        "  active: work",
        "  profiles:",
        "    work:",
        "      build:",
        "        models: [{ id: provider/here }]",
        "",
      ].join("\n"));
      const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
      const notify = vi.fn();
      wireBuckModels(api);
      const ctx = {
        cwd,
        hasUI: true,
        ui: { select: vi.fn(), input: vi.fn(), confirm: vi.fn(), notify },
        modelRegistry: {
          getAvailable: () => {
            throw new Error("registry exploded");
          },
        },
      };
      await registeredHandler(api)("--doctor", ctx);

      expect(notify).toHaveBeenCalledTimes(1);
      const [message, level] = notify.mock.calls[0]!;
      expect(level).toBe("error");
      expect(message).toContain("Model registry unavailable");
    });

    it("rejects unsupported arguments with a usage error and no side effects", async () => {
      const previous = process.env.OMP_AGENT_DIR;
      try {
        const cwd = tempDir();
        mkdirSync(join(cwd, ".omp"), { recursive: true });
        const projectPath = join(cwd, ".omp", "config.yml");
        writeFileSync(projectPath, "buckModels:\n  active: work\n  profiles:\n    work: {}\n");
        const projectBefore = readFileSync(projectPath, "utf8");
        const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
        const notify = vi.fn();
        const select = vi.fn();
        wireBuckModels(api);
        const ctx = {
          cwd,
          hasUI: true,
          ui: { select, input: vi.fn(), confirm: vi.fn(), notify },
          modelRegistry: { getAvailable: () => [{ provider: "provider", id: "here" }] },
        };
        await registeredHandler(api)("--audit", ctx);

        expect(notify).toHaveBeenCalledTimes(1);
        const [message, level] = notify.mock.calls[0]!;
        expect(level).toBe("error");
        expect(message).toContain("Usage:");
        expect(select).not.toHaveBeenCalled();
        expect(readFileSync(projectPath, "utf8")).toBe(projectBefore);
      } finally {
        if (previous === undefined) delete process.env.OMP_AGENT_DIR;
        else process.env.OMP_AGENT_DIR = previous;
      }
    });

    it("does not write a profile when the live registry throws", async () => {
      const cwd = tempDir();
      mkdirSync(join(cwd, ".omp"), { recursive: true });
      const projectPath = join(cwd, ".omp", "config.yml");
      const before = "buckModels:\n  profiles:\n    work:\n      build:\n        models: [{ id: provider/here }]\n";
      writeFileSync(projectPath, before);
      const api = { registerCommand: vi.fn() } as unknown as ExtensionAPI;
      const notify = vi.fn();
      const confirm = vi.fn(async () => true);
      const selects = ["Project (.omp/config.yml)", "Activate a profile", "work"];
      wireBuckModels(api);
      const ctx = {
        cwd,
        hasUI: true,
        ui: { select: vi.fn(async () => selects.shift()), input: vi.fn(), confirm, notify },
        modelRegistry: { getAvailable: () => { throw new Error("registry exploded"); } },
      };
      await registeredHandler(api)("", ctx);

      expect(notify).toHaveBeenCalledWith(expect.stringContaining("Model registry unavailable"), "error");
      expect(confirm).not.toHaveBeenCalled();
      expect(readFileSync(projectPath, "utf8")).toBe(before);
    });


    it("keeps the interactive editor untouched when no arguments are passed", async () => {
      const cwd = tempDir();
      mkdirSync(join(cwd, ".omp"), { recursive: true });
      writeFileSync(join(cwd, ".omp", "config.yml"), "buckModels:\n  profiles: {}\n");
      const harness = commandHarness({
        selects: ["Project (.omp/config.yml)", "Create or edit a profile"],
      });
      harness.ctx.cwd = cwd;
      await harness.command.handler("", harness.ctx);

      expect(harness.select).toHaveBeenCalledWith(
        "Write Buck model profile to",
        expect.arrayContaining(["Project (.omp/config.yml)", "User-global (~/.omp/agent/config.yml)"]),
      );
    });
  });
});
