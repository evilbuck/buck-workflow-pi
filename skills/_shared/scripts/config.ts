#!/usr/bin/env bun
/** Read the checkout's secret-free connector selections without executing commands. */
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";

const backends = {
  code_host: ["github", "gitlab", "bitbucket"],
  issue_tracker: ["github", "gitlab", "linear", "jira", "local"],
  logs: [null, "datadog", "grafana", "sentry"],
} as const;

export type ConnectorKind = keyof typeof backends;
export type ProjectConfig = { [K in ConnectorKind]: (typeof backends)[K][number] };

const defaults: ProjectConfig = { code_host: "github", issue_tracker: "github", logs: null };
const authEnv: Partial<Record<NonNullable<ProjectConfig[ConnectorKind]>, readonly string[]>> = {
  github: ["GH_TOKEN", "GITHUB_TOKEN"],
  gitlab: ["GITLAB_TOKEN", "GLAB_TOKEN"],
  bitbucket: ["BITBUCKET_TOKEN"],
  linear: ["LINEAR_API_KEY"],
  jira: ["JIRA_API_TOKEN"],
  datadog: ["DD_API_KEY"],
  grafana: ["GRAFANA_TOKEN"],
  sentry: ["SENTRY_AUTH_TOKEN"],
};

export class ConnectorConfigError extends Error {}

function checkoutRoot(cwd: string): string {
  let start: string;
  try {
    start = realpathSync(cwd);
  } catch {
    throw new ConnectorConfigError("Cannot resolve the connector config working directory.");
  }
  for (let dir = start; ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) return dir;
    if (dir === dirname(dir)) return start;
  }
}

function realEntry(path: string) {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}

function connectorKind(value: string): value is ConnectorKind {
  return Object.hasOwn(backends, value);
}

function parseLayer(value: unknown): Partial<ProjectConfig> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error();
  for (const [key, backend] of Object.entries(value)) {
    if (!connectorKind(key) || !(backends[key] as readonly unknown[]).includes(backend)) throw new Error();
  }
  return value as Partial<ProjectConfig>;
}

function readLayer(dir: string, file: string): Partial<ProjectConfig> {
  try {
    const path = join(dir, file);
    const entry = realEntry(path);
    if (!entry) return {};
    if (!entry.isFile()) throw new Error();
    return parseLayer(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    throw new ConnectorConfigError(`Invalid .buck/${file}: expected an object with supported connector selections only.`);
  }
}

/** Resolve at the nearest checkout root (or cwd outside Git); each layer must be valid on its own. */
export function loadProjectConfig(cwd: string): ProjectConfig {
  const dir = join(checkoutRoot(cwd), ".buck");
  try {
    const entry = realEntry(dir);
    if (!entry) return { ...defaults };
    if (!entry.isDirectory()) throw new Error();
  } catch {
    throw new ConnectorConfigError("Invalid .buck directory: expected a checkout-local directory.");
  }
  return { ...defaults, ...readLayer(dir, "config.json"), ...readLayer(dir, "config.local.json") };
}

/** Environment hints only, not a login or capability check. No values cross this boundary. */
export function connectorAuthPresence(backend: ProjectConfig[ConnectorKind], env = process.env): boolean {
  return backend !== null && (authEnv[backend]?.some((key) => Boolean(env[key])) ?? false);
}

function configCli(): void {
  try {
    const [action, key, ...extra] = process.argv.slice(2);
    if ((action !== "get" && action !== "auth") || !key || extra.length) {
      throw new ConnectorConfigError("Usage: bun config.ts <get|auth> <connector.key>");
    }
    if (!connectorKind(key)) throw new ConnectorConfigError("Unknown connector config key.");
    const value = loadProjectConfig(process.cwd())[key];
    console.log(JSON.stringify(action === "get" ? value : connectorAuthPresence(value)));
  } catch (error) {
    console.error(error instanceof ConnectorConfigError ? error.message : "Cannot read connector config.");
    process.exitCode = 1;
  }
}

if (import.meta.main) configCli();
