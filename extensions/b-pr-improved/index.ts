/**
 * Deterministic /b-pr extension
 *
 * Deterministic, code-driven PR creation — the extension counterpart to the
 * b-pr skill. The whole flow is orchestrated in code (not agent-interpreted
 * prose): it reuses skills/b-pr/scripts/pr-preflight.ts for the git/gh plumbing
 * (base cache, fetch, rebase, conflict detection, gather) and invokes the model
 * inline via createAgentSession for the two steps that need intelligence —
 * conflict resolution and PR-description synthesis — then creates the PR from a published head.
 *
 * Unlike the deprecated b-flow (xstate orchestration), this is a single
 * self-contained command. The deterministic
 * core (cache / fetch / rebase / conflict-detect / push / gh) always works;
 * the AI steps degrade gracefully if no model is available.
 *
 * Pi/OMP dispatch /b-pr here when loaded. Otherwise the prompt loads the
 * portable b-pr skill, which shares the preflight but does not push for the caller.
 */

import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileCaptured } from "../subprocess.js";
import { execGit } from "../git-exec.js";
import { createActivity, type Activity, type ActivityEvent } from "../extension-activity.js";
import { runOmpModelSession } from "../omp-models.js";
import {
  headSelector, observePublication, PrError, prError, requireLocalHead, requirePublished, verifiedPushUrl, type PrTarget,
} from "../../skills/b-pr/scripts/pr-publication.js";


const HERE = dirname(fileURLToPath(import.meta.url));
// The deterministic plumbing lives in one place — the b-pr skill's script.
const PREFLIGHT = join(HERE, "..", "..", "skills", "b-pr", "scripts", "pr-preflight.ts");
// Description wording lives in the skill. This command only fills the slots.
const DESCRIPTION_PROMPT = join(HERE, "..", "..", "skills", "b-pr", "description-prompt.md");

const MAX_CONFLICT_ATTEMPTS = 20;

// ---------- git / gh helpers ----------


async function execGitPush(args: string[], cwd: string): Promise<void> {
  const result = await execFileCaptured("git", args, cwd);
  if (result.code !== 0) {
    throw new PrError("git push failed. Check origin write access, the branch tip, and local hooks before retrying.");
  }
}

async function pushBranchIfAhead(
  cwd: string, branch: string, head: string, remoteTip: string | undefined, url: string, allowForceWithLease: boolean,
): Promise<void> {
  const remoteRef = `refs/remotes/origin/${branch}`;
  const branchRef = `refs/heads/${branch}`;
  const args = ["-c", `http.${url}.followRedirects=false`, "push", "--no-follow-tags", "--recurse-submodules=no"];
  if (!remoteTip) return execGitPush([...args, "origin", `${head}:${branchRef}`], cwd);

  const [behind, ahead] = execGit(["rev-list", "--left-right", "--count", `${remoteTip}...${head}`], cwd)
    .trim()
    .split(/\s+/)
    .map(Number);
  if (ahead === 0) return;
  if (behind > 0 && !allowForceWithLease) {
    throw new PrError(`${remoteRef} has ${behind} commit(s) missing locally; refusing to overwrite it.`);
  }

  if (behind > 0) {
    const tracked = execGit(["rev-parse", "--verify", remoteRef], cwd).trim();
    if (tracked !== remoteTip) throw new PrError(`${remoteRef} changed since fetch; refusing to overwrite it.`);
    args.push(`--force-with-lease=${branchRef}:${remoteTip}`);
  }
  await execGitPush([...args, "origin", `${head}:${branchRef}`], cwd);
}

function conflictedFiles(cwd: string): string[] {
  const raw = execGit(["diff", "--diff-filter=U", "--name-only"], cwd).trim();
  return raw ? raw.split("\n").filter(Boolean) : [];
}

// ---------- preflight (reuse the skill's script — single source of truth) ----------

interface Preflight {
  code: number;
  json: Record<string, unknown> | null;
}

async function runPreflight(args: string[], cwd: string): Promise<Preflight> {
  const { code, stdout } = await execFileCaptured("bun", [PREFLIGHT, ...args], cwd);
  let json: Record<string, unknown> | null = null;
  try {
    json = stdout.trim() ? (JSON.parse(stdout) as Record<string, unknown>) : null;
  } catch {
    json = null; // non-JSON error output
  }
  return { code, json };
}

// ---------- inline model invocation ----------

async function runModelSession(
  cwd: string,
  tools: string[],
  prompt: string,
  modelOverride: string | undefined,
  onActivity: (event: ActivityEvent) => void,
  timeoutMs = 120_000,
): Promise<string> {
  return runOmpModelSession({ cwd, tools, prompt, modelOverride, timeoutMs, onActivity });
}


// ---------- model step 1: resolve rebase conflicts ----------

// Returns true if the rebase completed cleanly. The model only reads + edits the
// conflicted files; this function does the deterministic git dance (add + continue)
// and loops until the rebase is done or attempts are exhausted.
async function resolveRebaseConflicts(
  cwd: string,
  baseRef: string,
  modelOverride: string | undefined,
  onActivity: (event: ActivityEvent) => void,
  notify: (msg: string, level: "info" | "warning") => void,
): Promise<boolean> {
  for (let attempt = 0; attempt < MAX_CONFLICT_ATTEMPTS; attempt++) {
    const files = conflictedFiles(cwd);
    if (files.length === 0) return true; // rebase complete

    const prompt =
      `You are resolving a git rebase conflict onto ${baseRef}. These files have unresolved conflict markers (<<<<<<< ======= >>>>>>>):\n\n` +
      files.map((f) => `- ${f}`).join("\n") +
      `\n\nFor EACH file: read it, reconcile both sides, remove ALL conflict markers, and write the correct merged content with the edit tool. ` +
      `Do NOT run git — only read and edit files. Prefer keeping both sides' changes when they don't truly conflict. ` +
      `Do not add commentary; just resolve the files.`;

    try {
      await runModelSession(cwd, ["read", "edit"], prompt, modelOverride, onActivity);
    } catch (e: unknown) {
      notify(`⚠️ conflict-resolution model call failed: ${(e as Error).message}. Resolve manually, then re-run /b-pr.`, "warning");
      return false;
    }

    for (const f of files) {
      try {
        execGit(["add", "--", f], cwd);
      } catch {
        // file may have been removed in the resolution — skip
      }
    }
    try {
      execGit(["rebase", "--continue"], cwd, { GIT_EDITOR: "true" });
    } catch {
      // --continue exits non-zero on the next conflict (expected — loop) or on a real error.
      if (conflictedFiles(cwd).length === 0) {
        notify("⚠️ git rebase --continue failed. Check the rebase state and hooks before retrying.", "warning");
        return false;
      }
    }
  }
  notify(`⚠️ gave up after ${MAX_CONFLICT_ATTEMPTS} conflict-resolution attempts. Resolve manually, then re-run /b-pr.`, "warning");
  return false;
}

// ---------- model step 2: PR description ----------

function fallbackDescription(gather: Record<string, unknown>): string {
  const commits = (gather.commits as Array<{ subject: string }>) ?? [];
  const impl = (gather.implementation_files as Array<{ path: string }>) ?? [];
  return [
    "## What & Why\n",
    commits[0]?.subject ?? "Pull request",
    "\n## Files Changed\n",
    impl.length ? impl.map((f) => `- \`${f.path}\``).join("\n") : "(none)",
    "\n## Commits\n",
    commits.length ? commits.map((c) => `- ${c.subject}`).join("\n") : "(none)",
  ].join("\n");
}

const MAX_DIFF_STAT_CHARS = 8000;

function descriptionDiffStat(cwd: string, gather: Record<string, unknown>): string {
  try {
    const base = (gather.base_ref as string) ?? (gather.chosen_base as string);
    return execGit(["diff", "--stat", `${base}...HEAD`], cwd).trim().slice(0, MAX_DIFF_STAT_CHARS);
  } catch {
    // Best-effort context: a missing base ref must not block description synthesis.
    return "";
  }
}

async function synthesizeDescription(
  cwd: string,
  gather: Record<string, unknown>,
  modelOverride: string | undefined,
  onActivity: (event: ActivityEvent) => void,
): Promise<string> {
  const commits = ((gather.commits as Array<{ subject: string; author: string }>) ?? [])
    .map((c) => `- ${c.subject} (${c.author})`)
    .join("\n");
  const impl = ((gather.implementation_files as Array<{ path: string; additions: number; deletions: number }>) ?? [])
    .map((f) => `- ${f.path} (+${f.additions}/-${f.deletions})`)
    .join("\n");
  const artifacts = ((gather.context_artifacts as Array<{ type: string; path: string; title?: string; goal?: string }>) ?? [])
    .map((a) => `- [${a.type}] ${a.path}: ${a.title ?? ""} — ${a.goal ?? ""}`)
    .join("\n");
  const diffStat = descriptionDiffStat(cwd, gather);
  const template = readFileSync(DESCRIPTION_PROMPT, "utf8");
  const prompt = template
    .replaceAll("<<IMPLEMENTATION_FILES>>", impl || "(none)")
    .replaceAll("<<COMMITS>>", commits || "(none)")
    .replaceAll("<<PLANNING_CONTEXT>>", artifacts || "(none)")
    .replaceAll("<<DIFF_STAT>>", diffStat || "(none)");
  try {
    const desc = await runModelSession(cwd, ["read"], prompt, modelOverride, onActivity);
    if (desc) return desc;
  } catch {
    // fall through to template
  }
  return fallbackDescription(gather);
}

function deriveTitle(gather: Record<string, unknown>): string {
  const first = ((gather.commits as Array<{ subject: string }>) ?? [])[0]?.subject ?? "Update";
  return first.slice(0, 72);
}

// ---------- args ----------

interface Options {
  base?: string;
  draft: boolean;
  dryRun: boolean;
  noCache: boolean;
  push: boolean;
  model?: string;
}

function parseArgs(args: string): Options {
  const tokens = args.split(/\s+/).filter(Boolean);
  const get = (flag: string): string | undefined => {
    const i = tokens.indexOf(flag);
    if (i === -1 || i + 1 >= tokens.length) return undefined;
    const next = tokens[i + 1];
    // Never consume another option as this one's value; fall through to detection.
    if (next.startsWith("-")) return undefined;
    return next;
  };
  return {
    base: get("--base"),
    draft: tokens.includes("--draft"),
    dryRun: tokens.includes("--dry-run"),
    noCache: tokens.includes("--no-cache"),
    push: tokens.includes("--push"),
    model: get("--model"),
  };
}

// ---------- command handler ----------

type Notify = (msg: string, level?: "info" | "warning" | "error") => void;

interface CommandUI {
  notify: Notify;
  setStatus?: (key: string, text?: string) => void;
  setWorkingMessage?: (message?: string) => void;
  setWidget?: (
    key: string,
    content: string[] | undefined,
    options?: { placement?: "aboveEditor" | "belowEditor" },
  ) => void;
}

/** Forward the operator's flags to the preflight script. */
function preflightArgs(opts: Options): string[] {
  const pfArgs: string[] = [];
  if (opts.base) pfArgs.push("--base", opts.base);
  if (opts.noCache) pfArgs.push("--no-cache");
  if (opts.dryRun) pfArgs.push("--dry-run");
  else if (opts.push) pfArgs.push("--push");
  return pfArgs;
}

/**
 * Run the preflight script through its three outcomes: success,
 * cache-miss (needs an explicit --base; caller stops after notifying),
 * and rebase conflict (resolved inline, then re-run to gather).
 * Returns the gathered preflight JSON plus whether a rebase happened,
 * or null when the operator was notified and the command should stop.
 */
interface PreflightOutcome {
  json: Record<string, unknown>;
  rebased: boolean;
}

/**
 * Resolve a rebase conflict inline (model edits the conflicted files,
 * this side does the deterministic git dance), then re-run the
 * preflight to gather. Null = operator was notified, stop the command.
 */
async function resolveConflictAndRerun(
  pf: Preflight,
  opts: Options,
  cwd: string,
  activity: Activity,
  notify: Notify,
): Promise<Preflight | null> {
  const base = (pf.json?.base_ref as string | undefined) ?? "base";
  activity.phase(`Rebase conflict in ${(pf.json?.conflicted_files as unknown[]).length} file(s). Resolving…`);
  const ok = await resolveRebaseConflicts(cwd, base, opts.model, activity.ingest, notify);
  if (!ok) return null;
  const rerunArgs = preflightArgs({ ...opts, base: pf.json?.chosen_base as string });
  activity.phase("preflight…");
  const rerun = await runPreflight(rerunArgs, cwd);
  if (rerun.code !== 0) {
    notify(`Preflight after rebase failed (exit ${rerun.code}): ${(rerun.json?.error as string) ?? "unknown"}`, "warning");
    return null;
  }
  return rerun;
}

function retryCommand(opts: Options): string {
  const retry = ["/b-pr", "--base", "<branch>", ...preflightArgs({ ...opts, push: false })];
  if (opts.draft) retry.push("--draft");
  if (opts.model) retry.push("--model", opts.model);
  if (opts.push) retry.push("--push");
  return retry.join(" ");
}

async function runPreflightPhase(
  opts: Options,
  cwd: string,
  activity: Activity,
  notify: Notify,
): Promise<PreflightOutcome | null> {
  activity.phase("preflight…");
  let pf = await runPreflight(preflightArgs(opts), cwd);
  let rebased = pf.json?.rebased === true;

  // Cache miss → the script surfaced candidates but no chosen base. Ask once.
  if (pf.code === 0 && pf.json && !pf.json.chosen_base && pf.json.base_candidates) {
    const names = (pf.json.base_candidates as Array<{ name: string }>).map((c) => c.name).join(", ");
    notify(`No cached base. Re-run: ${retryCommand(opts)} (candidates: ${names})`, "info");
    return null;
  }

  // Conflict → resolve in-line, then re-run the preflight to gather.
  if (pf.code === 3 && pf.json?.conflicted_files) {
    const rerun = await resolveConflictAndRerun(pf, opts, cwd, activity, notify);
    if (!rerun) return null;
    pf = rerun;
    rebased = true;
  }

  if (pf.code !== 0 || !pf.json) {
    notify(`Preflight failed (exit ${pf.code}): ${(pf.json?.error as string) ?? "no output"}`, "warning");
    return null;
  }

  return { json: pf.json, rebased };
}

async function publicationBeforeDraft(
  cwd: string, target: PrTarget, head: string, sha: string, push: boolean,
): Promise<string | undefined> {
  const tip = await observePublication(cwd, target, head, sha);
  if (!push) requirePublished(tip, sha, head, "Publish it explicitly or retry with /b-pr --push.");
  return tip;
}

async function publishWithOptIn(
  cwd: string, target: PrTarget, head: string, sha: string, tip: string | undefined, rebased: boolean, activity: Activity,
): Promise<void> {
  const url = await verifiedPushUrl(cwd, target.headRepo);
  const ref = `refs/heads/${head}`;
  const observed = await execFileCaptured("git", ["ls-remote", "--refs", "origin", ref], cwd);
  if (observed.code !== 0 || observed.stdout.trim() !== (tip ? `${tip}\t${ref}` : "")) {
    throw new PrError("Origin Git transport and the GitHub API disagree on the branch tip; refusing to push.");
  }
  await requireLocalHead(cwd, head, sha);
  activity.phase(`Pushing ${head}…`);
  await pushBranchIfAhead(cwd, head, sha, tip, url, rebased);
}

async function createPr(
  cwd: string, target: PrTarget, base: string, head: string, title: string, description: string, draft: boolean,
): Promise<string> {
  const args = ["pr", "create", "--repo", target.repo, "--base", base, "--head", headSelector(target, head),
    "--title", title, "--body", description];
  if (draft) args.push("--draft");
  const gh = await execFileCaptured("gh", args, cwd);
  if (gh.code !== 0) throw new PrError("gh pr create failed. Check authentication, repository access, and whether a PR already exists.");
  const link = gh.stdout.trim();
  const prefix = `https://${target.repo}/pull/`;
  if (!link.toLowerCase().startsWith(prefix) || !/^\d+$/.test(link.slice(prefix.length))) {
    throw new PrError("gh did not return a verified PR URL. Check whether the PR exists before retrying.");
  }
  return link;
}

async function runBPr(args: string, ctx: { cwd: string; ui: CommandUI }): Promise<void> {
  const cwd = ctx.cwd;
  const notify = ctx.ui.notify;
  const opts = parseArgs(args);
  const activity = createActivity({ ui: ctx.ui, command: "b-pr" });

  try {
    const pre = await runPreflightPhase(opts, cwd, activity, notify);
    if (!pre) return;
    const rebased = pre.rebased;

    const gather = pre.json;
    const base = gather.chosen_base as string;
    const head = gather.current_branch as string;
    const sha = gather.head_sha as string;

    if (opts.dryRun) {
      notify(`[dry-run] Would create PR: ${head} → ${base} (${(gather.commits as unknown[])?.length ?? 0} commits)`, "info");
      return;
    }

    const target = gather.pr_target as PrTarget;
    const tip = await publicationBeforeDraft(cwd, target, head, sha, opts.push);

    // 2. Synthesize description + title (model; degrades to a template).
    activity.phase("Synthesizing PR description…");
    const description = await synthesizeDescription(cwd, gather, opts.model, activity.ingest);
    const title = deriveTitle(gather);
    if (opts.push && tip !== sha) await publishWithOptIn(cwd, target, head, sha, tip, rebased, activity);
    requirePublished(await observePublication(cwd, target, head, sha), sha, head);
    await requireLocalHead(cwd, head, sha);

    // 3. Create the PR via gh.
    activity.phase("Creating PR with gh…");
    const link = await createPr(cwd, target, base, head, title, description, opts.draft);
    activity.succeed(`✅ PR created: ${link}`);
  } catch (e: unknown) {
    notify(`PR creation stopped: ${prError(e)}`, "warning");
  } finally {
    activity.dispose();
  }
}

// ---------- wiring ----------

export function wire(pi: ExtensionAPI): void {
  pi.registerCommand("b-pr", {
    description: "Create a PR from a published head; --push opts into publishing, --dry-run is read-only",
    getArgumentCompletions(prefix: string) {
      return ["--base", "--draft", "--dry-run", "--no-cache", "--model", "--push"]
        .filter((o) => o.startsWith(prefix))
        .map((o) => ({ value: o, label: o }));
    },
    handler: async (args: string, ctx: { cwd: string; ui: CommandUI }) => {
      await runBPr(args, ctx);
    },
  });
}
