import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import wireOmp from "./index.js";
import wirePi from "./pi-entry.js";
import { BUCK_STAGE_KEYS } from "./omp-models.js";
import {
  CONVERSATION_TAIL_CHARS,
  CONVERSATION_TAIL_MESSAGES,
  INTERACTIVE_STAGE_BY_SKILL,
  conversationTail,
  refusal,
  stageSkillFromSpawnKey,
  wireInteractiveModelSwitch,
  type InteractiveSelectRequest,
  type InteractiveSelectResult,
} from "./interactive-model-switch.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "interactive-switch-"));
  dirs.push(dir);
  return dir;
}

function fakeApi() {
  const handlers = new Map<string, Function[]>();
  const api = {
    on: vi.fn((event: string, handler: Function) => {
      const list = handlers.get(event) ?? [];
      list.push(handler);
      handlers.set(event, list);
    }),
    setModel: vi.fn(async (_model: unknown) => true),
    getThinkingLevel: vi.fn(() => "low"),
    setThinkingLevel: vi.fn(),
  };
  return { api: api as unknown as ExtensionAPI, handlers, setModel: api.setModel, setThinkingLevel: api.setThinkingLevel };
}

function host(cwd: string, messages: Array<{ role: string; content: string }> = []) {
  const models = {
    "provider/picked": { provider: "provider", id: "picked" },
    "provider/previous": { provider: "provider", id: "previous" },
  };
  return {
    cwd,
    model: models["provider/previous"],
    ui: { notify: vi.fn() },
    sessionManager: { getEntries: () => messages },
    modelRegistry: {
      getAvailable: () => Object.values(models),
      find: (provider: string, id: string) => models[`${provider}/${id}` as keyof typeof models],
    },
  };
}

async function emit(handlers: Map<string, Function[]>, event: string, payload: unknown, ctx: unknown) {
  let result: unknown;
  for (const handler of handlers.get(event) ?? []) result = await handler(payload, ctx);
  return result;
}

describe.each([["OMP", wireOmp], ["Pi", wirePi]] as const)("%s runtime entry", (_host, wire) => {
  it("exposes one deterministic command per checkpoint or PR verb", () => {
    const registerCommand = vi.fn();
    const { api } = fakeApi();
    Object.assign(api, { registerCommand, registerTool: vi.fn() });
    wire(api);
    const names = registerCommand.mock.calls.map(([name]) => String(name));
    expect(names.filter((name) => /^b-(commit|pr|save)(-|$)/.test(name)).sort()).toEqual([
      "b-commit", "b-pr", "b-save",
    ]);
  });
});

describe("interactive stage table", () => {
  it("covers every pinned stage except unwired choice and retired present", () => {
    const stages = new Set(Object.values(INTERACTIVE_STAGE_BY_SKILL));
    expect([...stages].sort()).toEqual(BUCK_STAGE_KEYS.filter((key) => key !== "choice" && key !== "present").sort());
    expect(INTERACTIVE_STAGE_BY_SKILL["b-build-hard"]).toBe("build");
    expect(INTERACTIVE_STAGE_BY_SKILL["b-grill-me"]).toBe("grill");
    expect("choice" in INTERACTIVE_STAGE_BY_SKILL).toBe(false);
    expect(INTERACTIVE_STAGE_BY_SKILL["b-save-improved"]).toBeUndefined();
  });
});

describe("conversation tail", () => {
  it("keeps only the last eight user and assistant messages and drops system and tool traffic", () => {
    const messages = [
      { role: "system", content: "secret-system" },
      { role: "toolResult", content: "secret-tool" },
      ...Array.from({ length: 10 }, (_, index) => ({ role: index % 2 === 0 ? "user" : "assistant", content: `m${index}` })),
    ];
    const tail = conversationTail(messages);
    expect(tail).not.toContain("secret-system");
    expect(tail).not.toContain("secret-tool");
    expect(tail).not.toContain("m0");
    expect(tail).not.toContain("m1");
    expect(tail.split("\n")).toHaveLength(CONVERSATION_TAIL_MESSAGES);
    expect(tail.endsWith("m9")).toBe(true);
  });

  it("trims oldest content first when the tail exceeds 12000 characters", () => {
    const messages = [
      { role: "user", content: "OLD".repeat(8_000) },
      { role: "assistant", content: "NEW".repeat(8_000) },
    ];
    const tail = conversationTail(messages);
    expect(tail.length).toBe(CONVERSATION_TAIL_CHARS);
    expect(tail.startsWith("OLD")).toBe(false);
    expect(tail.endsWith("NEW")).toBe(true);
  });
});

describe("interactive host adapter", () => {
  it("switches one mapped command and restores model and thinking on agent_end", async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, ".context", "2026-09-22.demo"), { recursive: true });
    writeFileSync(join(cwd, ".context", "2026-09-22.demo", "index.md"), "---\nstatus: active\n---\n");
    writeFileSync(join(cwd, ".context", "2026-09-22.demo", "plan-demo.md"), "# plan\n");
    mkdirSync(join(cwd, ".context", "workflow"), { recursive: true });
    const seen: InteractiveSelectRequest[] = [];
    const { api, handlers, setModel, setThinkingLevel } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async (request) => {
        seen.push(request);
        return { ok: true, id: "provider/picked", thinking: "high" };
      },
    });
    const ctx = host(cwd, [
      { role: "system", content: "do-not-send" },
      { role: "user", content: "plan the cutover" },
    ]);
    await emit(handlers, "session_start", {}, ctx);
    const input = await emit(handlers, "input", { text: "/b-build phase-4" }, ctx);
    expect(input).toEqual({ action: "continue" });
    expect(seen[0]).toMatchObject({
      skill: "b-build",
      stage: "build",
      commandText: "/b-build phase-4",
      subjectArtifacts: expect.arrayContaining([expect.stringMatching(/^workflow-artifact:/)]),
      conversationTail: "plan the cutover",
    });
    expect(seen[0]?.subjectArtifacts).toHaveLength(2);
    expect(setModel).toHaveBeenCalledTimes(1);
    expect(setThinkingLevel).toHaveBeenCalledWith("high");

    await emit(handlers, "input", { text: "/tokens" }, ctx);
    expect(seen).toHaveLength(1);
    expect(setModel).toHaveBeenCalledTimes(1);

    await emit(handlers, "agent_end", {}, ctx);
    expect(setModel).toHaveBeenCalledTimes(2);
    expect(setModel).toHaveBeenLastCalledWith({ provider: "provider", id: "previous" });
    expect(setThinkingLevel).toHaveBeenLastCalledWith("low");
  });

  it("routes /skill:-prefixed commands to the same stage", async () => {
    const seen: InteractiveSelectRequest[] = [];
    const { api, handlers, setModel } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async (request) => {
        seen.push(request);
        return { ok: true, id: "provider/picked", thinking: "high" };
      },
    });
    const ctx = host(tempDir());
    await emit(handlers, "session_start", {}, ctx);
    const input = await emit(handlers, "input", { text: "/skill:b-phase split the plan" }, ctx);
    expect(input).toEqual({ action: "continue" });
    expect(seen[0]).toMatchObject({ skill: "b-phase", stage: "phase" });
    expect(setModel).toHaveBeenCalledTimes(1);
  });

  it("leaves runtime checkpoint commands alone without disabling skill stage routing", async () => {
    const { api, handlers, setModel } = fakeApi();
    const select = vi.fn(async (): Promise<InteractiveSelectResult> => ({
      ok: true, id: "provider/picked", thinking: "high",
    }));
    wireInteractiveModelSwitch(api, { select });
    const ctx = host(tempDir());
    for (const text of ["/b-commit", "/b-save", "/b-commit --dry-run", "/b-save --dry-run"]) {
      expect(await emit(handlers, "input", { text }, ctx)).toEqual({ action: "continue" });
    }
    expect(select).not.toHaveBeenCalled();
    expect(setModel).not.toHaveBeenCalled();
    expect(await emit(handlers, "input", { text: "/skill:b-save" }, ctx)).toEqual({ action: "continue" });
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ stage: "save" }));
  });

  it("keeps the first snapshot across two mapped commands before agent_end", async () => {
    const { api, handlers, setModel } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async () => ({ ok: true, id: "provider/picked", thinking: "high" }),
    });
    const ctx = host(tempDir());
    setModel.mockImplementation(async (model) => {
      ctx.model = model as typeof ctx.model;
      return true;
    });
    await emit(handlers, "session_start", {}, ctx);
    await emit(handlers, "input", { text: "/b-build" }, ctx);
    await emit(handlers, "input", { text: "/b-review" }, ctx);
    await emit(handlers, "agent_end", {}, ctx);
    expect(setModel).toHaveBeenLastCalledWith({ provider: "provider", id: "previous" });
  });

  it("refuses a missing stage before the command continues and does not switch", async () => {
    const { api, handlers, setModel, setThinkingLevel } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async (): Promise<InteractiveSelectResult> => ({
        ok: false,
        message: 'buckModels profile "work" is missing stage "build"',
      }),
    });
    const ctx = host(tempDir());
    await emit(handlers, "session_start", {}, ctx);
    const input = await emit(handlers, "input", { text: "/b-build" }, ctx);
    expect(input).toEqual({ action: "handled" });
    expect(ctx.ui.notify).toHaveBeenCalledWith(expect.stringContaining('stage "build"'), "error");
    expect(ctx.ui.notify).toHaveBeenCalledWith(expect.stringContaining("No host-default model"), "error");
    expect(setModel).not.toHaveBeenCalled();
    expect(setThinkingLevel).not.toHaveBeenCalled();
    await emit(handlers, "agent_end", {}, ctx);
    expect(setModel).not.toHaveBeenCalled();
  });

  it("restores and refuses when applying the picked model throws", async () => {
    const { api, handlers, setModel } = fakeApi();
    setModel.mockRejectedValueOnce(new Error("registry exploded"));
    wireInteractiveModelSwitch(api, {
      select: async () => ({ ok: true, id: "provider/picked", thinking: "medium" }),
    });
    const ctx = host(tempDir());
    await emit(handlers, "session_start", {}, ctx);
    const input = await emit(handlers, "input", { text: "/b-review" }, ctx);
    expect(input).toEqual({ action: "handled" });
    expect(ctx.ui.notify).toHaveBeenCalledWith(expect.stringContaining("registry exploded"), "error");
    await emit(handlers, "agent_end", {}, ctx);
    expect(setModel).toHaveBeenCalledTimes(2);
  });

  it("does not restore over an explicit user model change", async () => {
    const { api, handlers, setModel } = fakeApi();
    let clock = 1_000;
    wireInteractiveModelSwitch(api, {
      now: () => clock,
      select: async () => ({ ok: true, id: "provider/picked", thinking: "off" }),
    });
    const ctx = host(tempDir());
    await emit(handlers, "session_start", {}, ctx);
    await emit(handlers, "input", { text: "/b-plan" }, ctx);
    clock += 500;
    await emit(handlers, "model_select", {}, ctx);
    await emit(handlers, "agent_end", {}, ctx);
    expect(setModel).toHaveBeenCalledTimes(1);
  });
});

describe("stageSkillFromSpawnKey", () => {
  it("maps stage skill prefixes to their respective BuckStageKey", () => {
    expect(stageSkillFromSpawnKey("b-build-hard")).toEqual({ skill: "b-build-hard", stage: "build" });
    expect(stageSkillFromSpawnKey("b-build-hard-phase-1")).toEqual({ skill: "b-build-hard", stage: "build" });
    expect(stageSkillFromSpawnKey("b-build")).toEqual({ skill: "b-build", stage: "build" });
    expect(stageSkillFromSpawnKey("b-build-phase-2")).toEqual({ skill: "b-build", stage: "build" });
    expect(stageSkillFromSpawnKey("b-review")).toEqual({ skill: "b-review", stage: "review" });
    expect(stageSkillFromSpawnKey("b-review-phase-3")).toEqual({ skill: "b-review", stage: "review" });
    expect(stageSkillFromSpawnKey("b-iterate")).toEqual({ skill: "b-iterate", stage: "iterate" });
    expect(stageSkillFromSpawnKey("b-iterate-issue-1")).toEqual({ skill: "b-iterate", stage: "iterate" });
    expect(stageSkillFromSpawnKey("b-docs")).toEqual({ skill: "b-docs", stage: "docs" });
    expect(stageSkillFromSpawnKey("b-howto")).toEqual({ skill: "b-howto", stage: "docs" });
    expect(stageSkillFromSpawnKey("b-save")).toEqual({ skill: "b-save", stage: "save" });
    expect(stageSkillFromSpawnKey("b-commit")).toEqual({ skill: "b-commit", stage: "commit" });
    expect(stageSkillFromSpawnKey("b-research")).toEqual({ skill: "b-research", stage: "research" });
    expect(stageSkillFromSpawnKey("b-explore")).toEqual({ skill: "b-explore", stage: "research" });
    expect(stageSkillFromSpawnKey("b-plan")).toEqual({ skill: "b-plan", stage: "brainstorm-plan" });
    expect(stageSkillFromSpawnKey("b-phase")).toEqual({ skill: "b-phase", stage: "phase" });
    expect(stageSkillFromSpawnKey("b-brainstorm")).toEqual({ skill: "b-brainstorm", stage: "brainstorm-plan" });
    expect(stageSkillFromSpawnKey("b-grill")).toEqual({ skill: "b-grill", stage: "grill" });
  });

  it("returns null for non-matching or unrecognized spawnKeys", () => {
    expect(stageSkillFromSpawnKey("")).toBeNull();
    expect(stageSkillFromSpawnKey("task-1")).toBeNull();
    expect(stageSkillFromSpawnKey("b-builder")).toBeNull();
    expect(stageSkillFromSpawnKey("random-agent")).toBeNull();
  });
});

describe("before_subagent_spawn eval model routing", () => {
  it("routes eval subagents with valid stage profile", async () => {
    const seen: InteractiveSelectRequest[] = [];
    const { api, handlers } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async (request) => {
        seen.push(request);
        return { ok: true, id: "provider/eval-picked", thinking: "high" };
      },
    });
    const ctx = host(tempDir());
    await emit(handlers, "session_start", {}, ctx);
    const result = await emit(
      handlers,
      "before_subagent_spawn",
      { invocationKind: "eval", spawnKey: "b-build-phase-1", prompt: "implement feature" },
      ctx,
    );
    expect(result).toEqual({ model: "provider/eval-picked", note: "buckModels:build" });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      skill: "b-build",
      stage: "build",
      commandText: "implement feature",
    });
  });

  it("returns refusal block when stage profile resolution fails", async () => {
    const { api, handlers } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async (): Promise<InteractiveSelectResult> => ({
        ok: false,
        message: 'buckModels profile "work" is missing stage "build"',
      }),
    });
    const ctx = host(tempDir());
    await emit(handlers, "session_start", {}, ctx);
    const result = await emit(
      handlers,
      "before_subagent_spawn",
      { invocationKind: "eval", spawnKey: "b-build-hard-phase-2" },
      ctx,
    );
    expect(result).toEqual({
      block: true,
      reason: refusal('buckModels profile "work" is missing stage "build"'),
    });
    expect(ctx.ui.notify).toHaveBeenCalledWith(
      expect.stringContaining('missing stage "build"'),
      "error",
    );
  });

  it("passes through non-eval invocations without modification", async () => {
    const seen: InteractiveSelectRequest[] = [];
    const { api, handlers } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async (request) => {
        seen.push(request);
        return { ok: true, id: "provider/eval-picked", thinking: "high" };
      },
    });
    const ctx = host(tempDir());
    const result = await emit(
      handlers,
      "before_subagent_spawn",
      { invocationKind: "interactive", spawnKey: "b-build-phase-1" },
      ctx,
    );
    expect(result).toBeUndefined();
    expect(seen).toHaveLength(0);
  });

  it("passes through unrecognized spawnKeys without modification", async () => {
    const seen: InteractiveSelectRequest[] = [];
    const { api, handlers } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async (request) => {
        seen.push(request);
        return { ok: true, id: "provider/eval-picked", thinking: "high" };
      },
    });
    const ctx = host(tempDir());
    const result = await emit(
      handlers,
      "before_subagent_spawn",
      { invocationKind: "eval", spawnKey: "custom-worker-task" },
      ctx,
    );
    expect(result).toBeUndefined();
    expect(seen).toHaveLength(0);
  });

  it("returns refusal block when select throws", async () => {
    const { api, handlers } = fakeApi();
    wireInteractiveModelSwitch(api, {
      select: async () => {
        throw new Error("profile read error");
      },
    });
    const ctx = host(tempDir());
    const result = await emit(
      handlers,
      "before_subagent_spawn",
      { invocationKind: "eval", spawnKey: "b-review" },
      ctx,
    );
    expect(result).toEqual({
      block: true,
      reason: refusal("profile read error"),
    });
    expect(ctx.ui.notify).toHaveBeenCalledWith(
      expect.stringContaining("profile read error"),
      "error",
    );
  });
});
