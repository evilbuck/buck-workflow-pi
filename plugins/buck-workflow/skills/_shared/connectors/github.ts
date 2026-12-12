/** GitHub execution boundary for Buck's built-in CLI adapters. */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ConnectorConfigError, loadProjectConfig, type ConnectorKind } from "../scripts/config.js";

export function requireGitHubConnector(cwd: string, kind: Exclude<ConnectorKind, "logs">): void {
  const backend = loadProjectConfig(cwd)[kind];
  if (backend !== "github") {
    throw new ConnectorConfigError(`No built-in GitHub operation for ${kind}: ${backend}. Use a matching adapter; no fallback was attempted.`);
  }
}

export function githubEnvironment(): NodeJS.ProcessEnv {
  return { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" };
}

const exec = promisify(execFile);

export async function runGitHub(cwd: string, args: string[], failure: string, timeout = 15_000): Promise<string> {
  try {
    const { stdout } = await exec("gh", args, {
      cwd, env: githubEnvironment(), encoding: "utf8", timeout, maxBuffer: 256 * 1024,
    });
    return stdout.trim();
  } catch {
    throw new ConnectorConfigError(failure);
  }
}

type CreatePr = { repo: string; base: string; head: string; title: string; draft: boolean } &
  ({ body: string } | { bodyFile: string });

/** Create using an explicit, already-verified repository and published head; never publish a branch. */
export async function createGitHubPr(cwd: string, input: CreatePr): Promise<string> {
  requireGitHubConnector(cwd, "code_host");
  const { repo, base, head, title, draft } = input;
  const body = "bodyFile" in input ? ["--body-file", input.bodyFile] : ["--body", input.body];
  const args = ["pr", "create", "--repo", repo, "--base", base, "--head", head, "--title", title, ...body];
  if (draft) args.push("--draft");
  const url = await runGitHub(cwd, args, "gh pr create failed. Check authentication, repository access, and whether a PR already exists.", 60_000);
  const prefix = `https://${repo.toLowerCase()}/pull/`;
  if (!url.toLowerCase().startsWith(prefix) || !/^[1-9]\d*$/.test(url.slice(prefix.length))) {
    throw new ConnectorConfigError("The connector did not return a verified PR URL. Check whether the PR exists before retrying.");
  }
  return url;
}
