import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { loadProjectConfig } from "./config.js";

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "buck-connectors-"));
  roots.push(root);
  const cwd = join(root, "src");
  mkdirSync(cwd);
  // Worktrees have a .git file, not a directory.
  writeFileSync(join(root, ".git"), "gitdir: fixture\n");
  const dir = join(root, ".buck");
  const put = (file: string, body: string) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, file), body);
  };
  const run = (...args: string[]) => spawnSync(process.execPath, [join(import.meta.dirname, "config.ts"), ...args], {
    cwd, env: { ...process.env, GH_TOKEN: "fixture-token-should-not-print", PATH: "" }, encoding: "utf8",
  });
  return { cwd, dir, put, run };
}

it("uses GitHub with no config and reports auth env presence without its value or a subprocess", () => {
  const { cwd, run } = fixture();
  expect(loadProjectConfig(cwd)).toEqual({ code_host: "github", issue_tracker: "github", logs: null });
  expect(run("get", "code_host")).toMatchObject({ status: 0, stdout: '"github"\n', stderr: "" });
  expect(run("auth", "code_host")).toMatchObject({ status: 0, stdout: "true\n", stderr: "" });
  expect(run("auth", "logs")).toMatchObject({ status: 0, stdout: "false\n", stderr: "" });
});

it("loads the checkout's local override from a nested cwd and preserves other shared selections", () => {
  const { cwd, put, run } = fixture();
  put("config.json", '{"code_host":"gitlab","issue_tracker":"linear","logs":"sentry"}');
  put("config.local.json", '{"issue_tracker":"jira","logs":null}');
  expect(loadProjectConfig(cwd)).toEqual({ code_host: "gitlab", issue_tracker: "jira", logs: null });
  expect(run("get", "issue_tracker")).toMatchObject({ status: 0, stdout: '"jira"\n', stderr: "" });
});

it("uses the physical checkout for a cwd symlink from a sibling checkout", () => {
  const project = fixture();
  project.put("config.json", '{"code_host":"gitlab","issue_tracker":"linear"}');
  project.put("config.local.json", '{"issue_tracker":"jira"}');
  const sibling = fixture();
  sibling.put("config.json", '{"code_host":"bitbucket"}');
  const linkedCwd = join(sibling.cwd, "linked-src");
  symlinkSync(project.cwd, linkedCwd, "dir");

  expect(loadProjectConfig(linkedCwd)).toEqual({ code_host: "gitlab", issue_tracker: "jira", logs: null });
  expect(() => loadProjectConfig(join(linkedCwd, "missing"))).toThrow(
    /^Cannot resolve the connector config working directory\.$/,
  );
});

it.each([
  '{"code_host":"fixture-secret-and-unknown-backend"}',
  '{"token":"fixture-secret"}',
  '{"command":"fixture-secret"}',
  '{"__proto__":{"fixture-secret":true}}',
  '{"logs":false}',
  '["fixture-secret"]',
  '{"code_host":"fixture-secret"',
])("fails closed and does not echo invalid shared config or fall back to valid local config (%#)", (bad) => {
  const { put, run } = fixture();
  put("config.json", bad);
  put("config.local.json", '{"code_host":"github"}');
  expect(run("get", "code_host")).toMatchObject({
    status: 1, stdout: "", stderr: "Invalid .buck/config.json: expected an object with supported connector selections only.\n",
  });
});

it("does not silently substitute defaults for an invalid local selection or an unknown dotted key", () => {
  const { put, run } = fixture();
  put("config.local.json", '{"issue_tracker":"other"}');
  expect(run("get", "issue_tracker")).toMatchObject({
    status: 1, stdout: "", stderr: "Invalid .buck/config.local.json: expected an object with supported connector selections only.\n",
  });
  expect(run("get", "code_host.command")).toMatchObject({ status: 1, stdout: "", stderr: "Unknown connector config key.\n" });
});

it("rejects a symlink instead of following it to another config file", () => {
  const { dir, put, run } = fixture();
  put("config.json", '{"code_host":"gitlab"}');
  symlinkSync("config.json", join(dir, "config.local.json"));
  expect(run("get", "code_host")).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("Invalid .buck/config.local.json") });
});
