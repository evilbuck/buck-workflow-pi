import type { ExtensionAPI, ExtensionUIDialogOptions } from "@mariozechner/pi-coding-agent";
import { existsSync, readFileSync } from "node:fs";
import { parse } from "yaml";
import {
  createProfileEditor,
  deriveStageUpdates,
  loadOmpPickerTui,
  type LoadPickerTui,
  seedProfileEditorState,
  type ModelPickerHost,
  type ProfileEditorOutcome,
  type ProfileEditorRunInput,
  type ProfileEditorState,
} from "./model-picker.js";
import {
  BUCK_STAGE_KEYS,
  globalOmpConfigPath,
  parseBuckModels,
  projectOmpConfigPath,
  writeBuckModelsScope,
  type BuckConfigSource,
  type BuckModelsConfig,
  type BuckProfileWrite,
  type BuckStageConfig,
  type BuckStageKey,
  type BuckThinking,
} from "../omp-models.js";
import { buildDoctorReport, type DoctorLoad } from "./doctor.js";

const PROJECT_SCOPE = "Project (.omp/config.yml)";
const GLOBAL_SCOPE = "User-global (~/.omp/agent/config.yml)";
const EDIT_PROFILE = "Create or edit a profile";
const ACTIVATE_PROFILE = "Activate a profile";
const CREATE_PROFILE = "Create a new profile";
/** Display prefix for existing profiles; reserved so picker labels round-trip. */
const EDIT_PROFILE_PREFIX = "Edit profile: ";
const OMIT_THINKING = "off (omit)";
const THINKING_CHOICES = [OMIT_THINKING, "minimal", "low", "medium", "high", "xhigh"] as const;

type NoticeLevel = "info" | "warning" | "error";

interface BuckModelsUI extends ModelPickerHost {
  select?: (prompt: string, items: string[]) => Promise<string | null | undefined>;
  input?: (prompt: string, placeholder?: string) => Promise<string | null | undefined>;
  confirm?: (title: string, message: string, opts?: ExtensionUIDialogOptions) => Promise<boolean>;
  notify: (message: string, level?: NoticeLevel) => void;
}

interface InteractiveBuckModelsUI extends BuckModelsUI {
  select: NonNullable<BuckModelsUI["select"]>;
  input: NonNullable<BuckModelsUI["input"]>;
  confirm: NonNullable<BuckModelsUI["confirm"]>;
}

interface BuckModelsContext {
  cwd: string;
  hasUI?: boolean;
  ui: BuckModelsUI;
  modelRegistry?: { getAvailable(): Array<{ provider: string; id: string }> };
}

export interface BuckModelsDeps {
  readText?: (path: string) => string;
  writeScope?: typeof writeBuckModelsScope;
  runProfileEditor?: (input: ProfileEditorRunInput) => Promise<ProfileEditorOutcome | null>;
  loadPickerTui?: LoadPickerTui;
  readDoctorLoad?: (cwd: string) => {
    project: BuckModelsConfig | null;
    globalConfig: BuckModelsConfig | null;
    invalidPath: string | null;
    invalidReason?: "yaml" | "unreadable" | null;
  };
}

function readText(path: string): string {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

function scopeFrom(choice: string): BuckConfigSource {
  return choice === PROJECT_SCOPE ? "project" : "global";
}

function targetConfig(scope: BuckConfigSource, project: BuckModelsConfig, globalConfig: BuckModelsConfig): BuckModelsConfig {
  return scope === "project" ? project : globalConfig;
}

function profileNames(scope: BuckConfigSource, project: BuckModelsConfig, globalConfig: BuckModelsConfig): string[] {
  const names = new Set(Object.keys(targetConfig(scope, project, globalConfig).profiles));
  if (scope === "project") {
    for (const name of Object.keys(globalConfig.profiles)) names.add(name);
  }
  return [...names].sort();
}

function stageAt(config: BuckModelsConfig, profile: string, stage: BuckStageKey): BuckStageConfig | undefined {
  const stages = config.profiles[profile]?.stages;
  if (!stages || !Object.prototype.hasOwnProperty.call(stages, stage)) return undefined;
  return stages[stage];
}

function effectiveStage(
  scope: BuckConfigSource,
  profile: string,
  stage: BuckStageKey,
  project: BuckModelsConfig,
  globalConfig: BuckModelsConfig,
): { stage?: BuckStageConfig; ownership: string } {
  if (scope === "global") {
    const globalStage = stageAt(globalConfig, profile, stage);
    return { stage: globalStage, ownership: globalStage ? "user-global owned" : "unset" };
  }
  const projectStage = stageAt(project, profile, stage);
  if (projectStage) return { stage: projectStage, ownership: "project-owned" };
  const globalStage = stageAt(globalConfig, profile, stage);
  return { stage: globalStage, ownership: globalStage ? "user-global fallthrough" : "unset" };
}

async function chooseProfile(
  ui: BuckModelsUI,
  action: string,
  names: string[],
): Promise<string | null> {
  if (action === ACTIVATE_PROFILE) {
    if (names.length === 0) {
      ui.notify("No Buck model profiles exist in this scope or its fallthrough.", "error");
      return null;
    }
    return (await ui.select?.("Profile to activate", names)) ?? null;
  }
  const profileChoices = names.map((name) => `${EDIT_PROFILE_PREFIX}${name}`);
  const selected = await ui.select?.("Profile to create or edit", [CREATE_PROFILE, ...profileChoices]);
  if (!selected) return null;
  if (selected !== CREATE_PROFILE) {
    const selectedIndex = profileChoices.indexOf(selected);
    return selectedIndex === -1 ? null : names[selectedIndex] ?? null;
  }
  const name = (await ui.input?.("New profile name"))?.trim();
  if (!name) return null;
  if (name === CREATE_PROFILE || name.startsWith(EDIT_PROFILE_PREFIX)) {
    ui.notify(`"${name}" collides with the profile picker labels; choose another name.`, "error");
    return null;
  }
  return name;
}

/** Resume state after the thinking prompt; a cancelled prompt resumes the editor unchanged. */
async function applyThinkingRequest(
  ui: InteractiveBuckModelsUI,
  outcome: Extract<ProfileEditorOutcome, { kind: "thinking-request" }>,
): Promise<ProfileEditorState> {
  const draft = outcome.resume.drafts[outcome.stage];
  const keepThinking = `Keep current (${draft.thinking})`;
  const choice = await ui.select(`Thinking for ${outcome.stage}`, [keepThinking, ...THINKING_CHOICES]);
  if (!choice || choice === keepThinking) return outcome.resume;
  const applied = choice === OMIT_THINKING ? "off" : choice;
  // Residual choice strings after the OMIT check are exactly the BuckThinking level names.
  const thinking = applied as BuckThinking;
  outcome.resume.drafts[outcome.stage].thinking = thinking;
  return outcome.resume;
}

async function editProfileStages(
  ui: InteractiveBuckModelsUI,
  scope: BuckConfigSource,
  profile: string,
  project: BuckModelsConfig,
  globalConfig: BuckModelsConfig,
  available: readonly string[],
  runEditor: NonNullable<BuckModelsDeps["runProfileEditor"]>,
): Promise<BuckProfileWrite["stages"] | null> {
  const baselines: ProfileEditorRunInput["baselines"] = {};
  // Cast safe: the loop below fills every BuckStageKey before the map is read.
  const ownerships = {} as ProfileEditorRunInput["ownerships"];
  for (const key of BUCK_STAGE_KEYS) {
    const effective = effectiveStage(scope, profile, key, project, globalConfig);
    if (effective.stage) baselines[key] = effective.stage;
    ownerships[key] = effective.ownership;
  }
  let state = seedProfileEditorState(baselines);
  for (;;) {
    const outcome = await runEditor({
      profile,
      scope: scope === "project" ? "project" : "user-global",
      state,
      baselines,
      ownerships,
      available,
    });
    if (!outcome || outcome.kind === "cancel") return null;
    if (outcome.kind === "submit") return deriveStageUpdates(outcome.drafts, baselines);
    state = await applyThinkingRequest(ui, outcome);
  }
}

function unavailableIds(
  scope: BuckConfigSource,
  profile: string,
  stages: BuckProfileWrite["stages"],
  project: BuckModelsConfig,
  globalConfig: BuckModelsConfig,
  available: ReadonlySet<string>,
): string[] {
  const unavailable = new Set<string>();
  for (const key of BUCK_STAGE_KEYS) {
    const stage = Object.prototype.hasOwnProperty.call(stages, key)
      ? stages[key]
      : effectiveStage(scope, profile, key, project, globalConfig).stage;
    for (const model of stage?.models ?? []) {
      if (!available.has(model.id)) unavailable.add(model.id);
    }
  }
  return [...unavailable].sort();
}

function interactiveUi(ctx: BuckModelsContext): InteractiveBuckModelsUI | null {
  const ui = ctx.ui;
  if (!ctx.hasUI || !ui.select || !ui.input || !ui.confirm) {
    ui.notify("/buck-models requires an interactive host UI.", "error");
    return null;
  }
  return ui as InteractiveBuckModelsUI;
}

function readConfigs(cwd: string, load: (path: string) => string): {
  project: BuckModelsConfig;
  globalConfig: BuckModelsConfig;
} {
  return {
    project: parseBuckModels(load(projectOmpConfigPath(cwd))),
    globalConfig: parseBuckModels(load(globalOmpConfigPath())),
  };
}

/**
 * Parse text captured from a single read. Invalid YAML is invalid config —
 * never an empty scope — so the doctor fails closed on the content it saw.
 */
function parseBuckModelsOnce(text: string, path: string): { config: BuckModelsConfig; invalidPath: string | null } {
  try {
    parse(text);
  } catch {
    return { config: { active: "", profiles: {} }, invalidPath: path };
  }
  return { config: parseBuckModels(text), invalidPath: null };
}

function readDoctorLoad(cwd: string, load: (path: string) => string): {
  project: BuckModelsConfig | null;
  globalConfig: BuckModelsConfig | null;
  invalidPath: string | null;
  invalidReason: "yaml" | "unreadable" | null;
} {
  const projectPath = projectOmpConfigPath(cwd);
  const globalPath = globalOmpConfigPath();
  let project: BuckModelsConfig | null = null;
  let globalConfig: BuckModelsConfig | null = null;
  let invalidPath: string | null = null;
  let invalidReason: "yaml" | "unreadable" | null = null;
  const remember = (path: string, reason: "yaml" | "unreadable"): void => {
    if (invalidPath !== null) return;
    invalidPath = path;
    invalidReason = reason;
  };
  // IO failures are unreadable, not invalid YAML. Each path is read once.
  try {
    const projectRaw = load(projectPath);
    if (projectRaw.length > 0) {
      const parsed = parseBuckModelsOnce(projectRaw, projectPath);
      if (parsed.invalidPath) remember(parsed.invalidPath, "yaml");
      project = parsed.config;
    }
  } catch {
    remember(projectPath, "unreadable");
  }
  try {
    const globalRaw = load(globalPath);
    if (globalRaw.length > 0) {
      const parsed = parseBuckModelsOnce(globalRaw, globalPath);
      if (parsed.invalidPath) remember(parsed.invalidPath, "yaml");
      globalConfig = parsed.config;
    }
  } catch {
    remember(globalPath, "unreadable");
  }
  return { project, globalConfig, invalidPath, invalidReason };
}

function availableIds(ctx: BuckModelsContext): ReadonlySet<string> | null {
  if (!ctx.modelRegistry || typeof ctx.modelRegistry.getAvailable !== "function") return null;
  const ids = new Set<string>();
  let models: Iterable<{ provider: string; id: string }>;
  try {
    models = ctx.modelRegistry.getAvailable();
  } catch {
    return null;
  }
  for (const model of models) {
    ids.add(`${model.provider}/${model.id}`);
  }
  return ids;
}

async function runDoctor(ctx: BuckModelsContext, deps: BuckModelsDeps): Promise<void> {
  try {
    const load = deps.readDoctorLoad ?? ((cwd: string) => readDoctorLoad(cwd, deps.readText ?? readText));
    const { project, globalConfig, invalidPath, invalidReason } = load(ctx.cwd);
    const doctorLoad: DoctorLoad = {
      project,
      global: globalConfig,
      invalidPath,
      ...(invalidReason ? { invalidReason } : {}),
      availableIds: availableIds(ctx),
    };
    const report = buildDoctorReport(doctorLoad);
    ctx.ui.notify(report.text, report.severity);
  } catch (error) {
    ctx.ui.notify(`/buck-models --doctor failed: ${error instanceof Error ? error.message : String(error)}`, "error");
  }
}

function liveModelIds(ctx: BuckModelsContext): string[] | null {
  if (!ctx.modelRegistry || typeof ctx.modelRegistry.getAvailable !== "function") return [];
  try {
    return ctx.modelRegistry.getAvailable().map((model) => `${model.provider}/${model.id}`);
  } catch {
    return null;
  }
}

function defaultProfileEditor(
  ui: BuckModelsUI,
  loadPickerTui: LoadPickerTui = loadOmpPickerTui,
): NonNullable<BuckModelsDeps["runProfileEditor"]> {
  return async (input: ProfileEditorRunInput) => {
    if (!ui.custom) {
      ui.notify("/buck-models needs a profile editor. This host UI cannot show one.", "error");
      return null;
    }
    return ui.custom(async (tui, theme, keybindings, done) => createProfileEditor({
      ...input,
      theme,
      keybindings,
      done,
      requestRender: () => tui.requestRender(),
      terminalRows: () => tui.size?.().rows ?? tui.terminal?.rows,
    }, await loadPickerTui(keybindings)), { overlay: true });
  };
}

async function buildProfileUpdate(
  ui: InteractiveBuckModelsUI,
  ctx: BuckModelsContext,
  scope: BuckConfigSource,
  profile: string,
  action: string,
  project: BuckModelsConfig,
  globalConfig: BuckModelsConfig,
  runEditor: NonNullable<BuckModelsDeps["runProfileEditor"]>,
): Promise<BuckProfileWrite | null> {
  const available = liveModelIds(ctx);
  if (available === null) {
    ui.notify("Model registry unavailable; cannot edit Buck model profiles.", "error");
    return null;
  }
  const stages = action === EDIT_PROFILE
    ? await editProfileStages(ui, scope, profile, project, globalConfig, available, runEditor)
    : {};
  if (stages === null) return null;
  const activate = action === ACTIVATE_PROFILE
    ? true
    : await ui.confirm("Activate profile", `Make "${profile}" active in ${scope} scope?`);
  const unavailable = unavailableIds(scope, profile, stages, project, globalConfig, new Set(available));
  if (unavailable.length > 0) {
    ui.notify(`Unavailable model ids will still be saved: ${unavailable.join(", ")}`, "warning");
  }
  return { active: activate ? profile : undefined, profile, stages };
}

async function runCommand(ctx: BuckModelsContext, deps: BuckModelsDeps, args: string): Promise<void> {
  const routed = await dispatchArgs(ctx, args, deps);
  if (routed !== "interactive") return;
  await runInteractive(ctx, deps);
}

async function runInteractive(ctx: BuckModelsContext, deps: BuckModelsDeps): Promise<void> {
  const ic = await collectInteractiveContext(ctx, deps);
  if (!ic) return;
  const action = await ic.ui.select("Buck model profile action", [EDIT_PROFILE, ACTIVATE_PROFILE]);
  if (!action) return;
  const profile = await chooseProfile(ic.ui, action, profileNames(ic.scope, ic.project, ic.globalConfig));
  if (!profile) return;
  const update = await buildProfileUpdate(
    ic.ui,
    ctx,
    ic.scope,
    profile,
    action,
    ic.project,
    ic.globalConfig,
    ic.runEditor,
  );
  if (!update) return;
  await persistProfileUpdate(ic.ui, ic.scope, update, ctx.cwd, deps.writeScope ?? writeBuckModelsScope);
}

interface InteractiveContext {
  ui: InteractiveBuckModelsUI;
  scope: BuckConfigSource;
  project: BuckModelsConfig;
  globalConfig: BuckModelsConfig;
  runEditor: NonNullable<BuckModelsDeps["runProfileEditor"]>;
}

async function collectInteractiveContext(
  ctx: BuckModelsContext,
  deps: BuckModelsDeps,
): Promise<InteractiveContext | null> {
  const ui = interactiveUi(ctx);
  if (!ui) return null;
  const chosenScope = await ui.select("Write Buck model profile to", [PROJECT_SCOPE, GLOBAL_SCOPE]);
  if (!chosenScope) return null;
  const scope = scopeFrom(chosenScope);
  const { project, globalConfig } = readConfigs(ctx.cwd, deps.readText ?? readText);
  return {
    ui,
    scope,
    project,
    globalConfig,
    runEditor: deps.runProfileEditor ?? defaultProfileEditor(ui, deps.loadPickerTui),
  };
}

async function persistProfileUpdate(
  ui: InteractiveBuckModelsUI,
  scope: BuckConfigSource,
  update: BuckProfileWrite,
  cwd: string,
  writeScope: NonNullable<BuckModelsDeps["writeScope"]>,
): Promise<void> {
  const save = await ui.confirm("Save Buck model profile", `Write profile "${update.profile}" to ${scope} scope?`);
  if (!save) return;
  const path = writeScope({ scope, cwd, ...update });
  ui.notify(`Saved ${scope} profile "${update.profile}" to ${path}.`, "info");
}

type CommandRoute = "interactive" | "handled";

async function dispatchArgs(ctx: BuckModelsContext, args: string, deps: BuckModelsDeps): Promise<CommandRoute> {
  const trimmed = args.trim();
  if (trimmed === "--doctor") {
    await runDoctor(ctx, deps);
    return "handled";
  }
  if (trimmed !== "") {
    ctx.ui.notify(
      'Usage: /buck-models [--doctor]\n  --doctor  read-only audit of every saved Buck model profile against the live registry.',
      "error",
    );
    return "handled";
  }
  return "interactive";
}

export function wireBuckModels(pi: ExtensionAPI, deps: BuckModelsDeps = {}): void {
  pi.registerCommand("buck-models", {
    description: "Create, edit, and activate project or user-global Buck model profiles. Pass --doctor for a read-only availability audit.",
    handler: async (args: string, ctx: unknown) => runCommand(ctx as BuckModelsContext, deps, args),
  });
}
