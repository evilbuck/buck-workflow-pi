#!/usr/bin/env bun
// Repository selection and read-only GitHub publication evidence for both /b-pr paths.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createGitHubPr, requireGitHubConnector, runGitHub } from "../../_shared/connectors/github.js";
import { ConnectorConfigError } from "../../_shared/scripts/config.js";

const exec = promisify(execFile);
const REPO = /^[A-Z0-9][A-Z0-9-]*\/[A-Z0-9_.-]+$/i;
const REMOTE = /^[A-Z0-9][A-Z0-9_./-]*$/i;
const OID = /^[0-9a-f]{40}$/;

export class PrError extends Error {}

export function prError(error: unknown): string {
  return error instanceof PrError || error instanceof ConnectorConfigError
    ? error.message : "Unexpected PR command failure. Check Git and GitHub access, then retry.";
}

async function read(
  cwd: string, bin: string, args: string[], failure: string, allowMissing = false, trim = true,
): Promise<string> {
  try {
    const { stdout } = await exec(bin, args, {
      cwd, encoding: "utf8", timeout: 15_000, maxBuffer: 256 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1" },
    });
    return trim ? stdout.trim() : stdout;
  } catch (error) {
    if (allowMissing && error instanceof Error && "code" in error && error.code === 1) return "";
    throw new PrError(failure);
  }
}

function git(cwd: string, args: string[], allowMissing = false): Promise<string> {
  return read(cwd, "git", args, `Cannot verify PR target or publication: git ${args[0]} failed. Check the repository configuration.`, allowMissing);
}

function ghRepo(value: string): string | undefined {
  const key = value.toLowerCase();
  const repo = key.startsWith("github.com/") ? repoName(key) : key;
  return REPO.test(repo) ? `github.com/${repo}` : undefined;
}

function githubUrl(url: string): string | undefined {
  if (url.includes("\n") || url.includes("\r")) return undefined;
  const repo = /^(?:https:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url)?.[1];
  return repo && ghRepo(repo);
}

async function remoteUrl(cwd: string, remote: string, push = false): Promise<string> {
  const failure = "Cannot verify the Git URL for the PR target.";
  const args = ["remote", "get-url", "--all", ...(push ? ["--push"] : []), remote];
  const url = await read(cwd, "git", args, failure, false, false);
  return url.replace(/\r?\n$/, "");
}

interface BaseRemote {
  remote: string;
  url?: string;
}

export interface PrTarget extends BaseRemote {
  repo: string;
  headRepo: string;
}

function repoName(repo: string): string {
  return repo.slice("github.com/".length);
}

async function baseForOverride(cwd: string, remotes: string[], repo: string): Promise<BaseRemote> {
  const matches: string[] = [];
  for (const remote of remotes) {
    if (await repoForRemote(cwd, remote) === repo) matches.push(remote);
  }
  if (matches.length > 1) throw new PrError("GH_REPO matches multiple Git remotes; keep one base remote before retrying.");
  if (matches.length === 1) return { remote: matches[0] };
  // An explicit GH_REPO need not have a configured remote. Fetch to an isolated
  // tracking namespace, without adding a Git remote or borrowing origin's base.
  const remote = `b-pr/${repoName(repo)}`;
  if (remotes.includes(remote)) throw new PrError("The GH_REPO tracking namespace conflicts with a configured Git remote.");
  return { remote, url: `https://${repo}.git` };
}

async function repoForRemote(cwd: string, remote: string): Promise<string | undefined> {
  if (!REMOTE.test(remote)) return undefined;
  return githubUrl(await remoteUrl(cwd, remote));
}

async function configuredBase(cwd: string, remotes: string[]): Promise<BaseRemote> {
  if (process.env.GH_REPO) {
    const repo = ghRepo(process.env.GH_REPO);
    if (!repo) throw new PrError("GH_REPO must name one github.com repository.");
    return baseForOverride(cwd, remotes, repo);
  }
  const entries = await git(cwd, ["config", "--get-regexp", "^remote\\..*\\.gh-resolved$", "^base$"], true);
  if (!entries) return { remote: "origin" };
  const remote = /^remote\.(.+)\.gh-resolved base$/.exec(entries)?.[1];
  if (!remote || !REMOTE.test(remote) || !remotes.includes(remote)
      || !await git(cwd, ["config", "--get-all", `remote.${remote}.url`], true)) {
    throw new PrError("The configured gh base remote is unknown or ambiguous; set one gh default or GH_REPO.");
  }
  return { remote };
}

async function githubJson<T>(cwd: string, args: string[], failure: string): Promise<T> {
  const stdout = await runGitHub(cwd, ["api", "--hostname", "github.com", ...args], failure);
  try {
    return JSON.parse(stdout) as T;
  } catch {
    throw new PrError(failure);
  }
}

async function requireGitHubTarget(cwd: string, headRepo: string, repo: string): Promise<void> {
  type Repo = { full_name?: string };
  const missing = "Cannot verify the origin repository through the GitHub API. Check gh authentication and repository access.";
  const info = await githubJson<Repo & { fork?: boolean; parent?: Repo; source?: Repo }>(
    cwd, [`repos/${repoName(headRepo)}`], missing,
  );
  if (info?.full_name?.toLowerCase() !== repoName(headRepo)) throw new PrError(missing);
  if (repo === headRepo) return;
  const baseName = repoName(repo);
  if (info.fork !== true || (info.parent?.full_name?.toLowerCase() !== baseName && info.source?.full_name?.toLowerCase() !== baseName)) {
    throw new PrError("Cannot verify the configured base: GitHub must identify it as origin's fork parent or source.");
  }
}

export async function previewBase(cwd: string): Promise<BaseRemote & { repo?: string }> {
  requireGitHubConnector(cwd, "code_host");
  const remotes = (await git(cwd, ["remote"])).split("\n");
  const base = await configuredBase(cwd, remotes);
  if (!remotes.includes(base.remote) && !base.url) return base;
  const repo = base.url ? githubUrl(base.url) : await repoForRemote(cwd, base.remote);
  return { ...base, repo };
}

export async function resolveTarget(cwd: string, push = false): Promise<PrTarget> {
  requireGitHubConnector(cwd, "code_host");
  const remotes = (await git(cwd, ["remote"])).split("\n");
  if (!remotes.includes("origin")) throw new PrError("Cannot verify PR target: configure a GitHub origin.");
  const headRepo = await repoForRemote(cwd, "origin");
  if (!headRepo) throw new PrError("Cannot verify PR target: origin must name one GitHub repository.");
  const base = await configuredBase(cwd, remotes);
  const repo = base.remote === "origin" ? headRepo : base.url ? githubUrl(base.url) : await repoForRemote(cwd, base.remote);
  if (!repo) throw new PrError("Cannot verify PR target: the configured base remote must name one GitHub repository.");
  await requireGitHubTarget(cwd, headRepo, repo);
  if (push) await verifiedPushUrl(cwd, headRepo);
  return { ...base, repo, headRepo };
}

async function requireDirectSsh(cwd: string, failure: string): Promise<void> {
  if (process.env.GIT_SSH || process.env.GIT_SSH_COMMAND || process.env.GIT_SSH_VARIANT) throw new PrError(failure);
  if (await git(cwd, ["config", "--get-regexp", "^(core\\.sshcommand|ssh\\.variant)$"], true)) throw new PrError(failure);
  const config = await read(cwd, "ssh", ["-G", "git@github.com"], failure);
  const lines = new Set(config.split("\n"));
  if (!["hostname github.com", "user git", "port 22"].every((entry) => lines.has(entry))) throw new PrError(failure);
  if (/^(proxycommand|proxyjump|hostkeyalias|knownhostscommand|controlpath) (?!none$).+|^stricthostkeychecking (no|off)$/m.test(config)) {
    throw new PrError(failure);
  }
}

export async function verifiedPushUrl(cwd: string, headRepo: string): Promise<string> {
  requireGitHubConnector(cwd, "code_host");
  const failure = "Cannot verify origin push transport; use one direct GitHub URL without a transport override.";
  const url = await remoteUrl(cwd, "origin", true);
  if (githubUrl(url) !== headRepo || await repoForRemote(cwd, "origin") !== headRepo) throw new PrError(failure);
  if (await git(cwd, ["config", "--get-regexp", "^remote\\.origin\\.(vcs|mirror|receivepack|uploadpack)$"], true)) {
    throw new PrError(failure);
  }
  if (!/^https:/i.test(url)) {
    await requireDirectSsh(cwd, failure);
  } else {
    const ssl = await git(cwd, ["config", "--type=bool", "--get-urlmatch", "http.sslVerify", url], true);
    if (ssl === "false" || process.env.GIT_SSL_NO_VERIFY) throw new PrError(failure);
  }
  return url;
}

export async function requireLocalHead(cwd: string, head: string, sha: string): Promise<void> {
  if (!OID.test(sha) || await git(cwd, ["symbolic-ref", "--quiet", "HEAD"]) !== `refs/heads/${head}`
      || await git(cwd, ["rev-parse", "HEAD"]) !== sha) {
    throw new PrError("Local HEAD changed after preflight; re-run /b-pr.");
  }
}

// A GraphQL ref is null when absent; an auth, repository or API failure is not absence.
const HEAD_QUERY = `query($owner:String!,$name:String!,$ref:String!){
  repository(owner:$owner,name:$name){nameWithOwner ref(qualifiedName:$ref){target{oid}}}
}`;

export async function observePublication(cwd: string, target: PrTarget, head: string, sha: string): Promise<string | undefined> {
  requireGitHubConnector(cwd, "code_host");
  await requireLocalHead(cwd, head, sha);
  if (await repoForRemote(cwd, "origin") !== target.headRepo) {
    throw new PrError("Origin changed after preflight; re-run /b-pr.");
  }
  const [owner, name] = repoName(target.headRepo).split("/");
  const failure = "Cannot verify the origin head through the GitHub API. Check gh authentication and repository access.";
  type HeadResult = { errors?: unknown; data?: {
    repository?: { nameWithOwner?: string; ref?: null | { target?: { oid?: string } } };
  } };
  const result = await githubJson<HeadResult>(cwd, [
    "graphql", "-f", `query=${HEAD_QUERY}`, "-f", `owner=${owner}`, "-f", `name=${name}`, "-f", `ref=refs/heads/${head}`,
  ], failure);
  const repo = result?.data?.repository;
  if (result?.errors || repo?.nameWithOwner?.toLowerCase() !== repoName(target.headRepo)) throw new PrError(failure);
  if (repo.ref === null) return undefined;
  const oid = repo.ref?.target?.oid;
  if (!oid || !OID.test(oid)) throw new PrError(failure);
  return oid;
}

export function headSelector(target: PrTarget, head: string): string {
  return target.repo === target.headRepo ? head : `${repoName(target.headRepo).split("/")[0]}:${head}`;
}

export function requirePublished(tip: string | undefined, sha: string, head: string, pushHint = "Publish it explicitly, then retry."): void {
  if (tip === sha) return;
  const reason = tip ? "points to a different commit than local HEAD" : "does not exist";
  throw new PrError(`GitHub origin/${head} ${reason}. ${pushHint}`);
}

function parseCreateArgs([mode, title, bodyFile, draft, ...extra]: string[]) {
  if (mode !== "--create" || !title || !bodyFile || (draft !== undefined && draft !== "--draft") || extra.length) {
    throw new PrError("Expected --create <title> <body-file> [--draft].");
  }
  return { title, bodyFile, draft: draft === "--draft" };
}

function requireSameTarget(target: PrTarget, baseRepo?: string, headRepo?: string): void {
  if (baseRepo !== target.repo || headRepo !== target.headRepo) {
    throw new PrError("PR target changed after preflight; re-run /b-pr.");
  }
}

function publicationArgs([base, head, sha, baseRepo, headRepo, ...create]: string[]) {
  if (!base || !head || !sha) throw new PrError("Usage: bun pr-publication.ts <base> <head> <head-sha> [<base-repo> <head-repo>]");
  return { base, head, sha, baseRepo, headRepo, create: create.length ? parseCreateArgs(create) : undefined };
}

async function publicationCli(): Promise<void> {
  try {
    const { base, head, sha, baseRepo, headRepo, create } = publicationArgs(process.argv.slice(2));
    const cwd = process.cwd();
    const target = await resolveTarget(cwd);
    if (base === head && target.repo === target.headRepo) throw new PrError("PR head and base must be different branches.");
    if (create || baseRepo !== undefined) requireSameTarget(target, baseRepo, headRepo);
    requirePublished(await observePublication(cwd, target, head, sha), sha, head);
    await requireLocalHead(cwd, head, sha);
    const repo = target.repo;
    const qualified = headSelector(target, head);
    if (create) console.log(await createGitHubPr(cwd, { ...create, repo, base, head: qualified }));
    else console.log(JSON.stringify({ repo, head: qualified }));
  } catch (error) {
    console.error(prError(error));
    process.exitCode = 1;
  }
}

if (import.meta.main) await publicationCli();
