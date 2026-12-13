import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, expect, it } from "vitest";

const subject = "2026-12-11.offline-tracker";
const slug = "retry-budget";
const repo = "offline/widgets";
const url = "https://github.com/offline/widgets/issues/42";
const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

function fixture(adapter: "sqlite" | "repo-files" = "sqlite", namedCheckout = false) {
  const root = mkdtempSync(join(tmpdir(), "tracker-attempt-"));
  roots.push(root);
  const config = join(root, "config.yaml");
  writeFileSync(config, `version: 1\nstorage:\n  adapter: ${adapter}\n${adapter === "sqlite" ? `  database: ${join(root, "state.sqlite")}\n` : ""}`);
  const cwd = namedCheckout ? join(root, "owner") : root;
  if (namedCheckout) {
    execFileSync("git", ["init", "-q", "-b", "topic", cwd]);
    execFileSync("git", ["-c", "user.email=fixture@example.test", "-c", "user.name=Fixture", "-C", cwd,
      "commit", "--no-gpg-sign", "-qm", "fixture", "--allow-empty"]);
  }
  const env = { ...process.env, PATH: namedCheckout ? process.env.PATH : root, GIT_ALLOW_PROTOCOL: "file",
    BUCK_WORKFLOW_CONFIG: config, XDG_CONFIG_HOME: join(root, "identity") };
  const run = (script: string, args: string[], from = cwd) => spawnSync(process.execPath, [script, ...args], { cwd: from, env, encoding: "utf8" });
  const state = (op: string, request: object) => run(resolve(import.meta.dirname, "../../_shared/scripts/workflow-state-cli.ts"),
    [op, "--subject", subject, JSON.stringify(request)]);
  const saveDraft = (expectedRevision: string | null, body: string) => {
    const result = state("write", { kind: "backlog", logicalName: `github-issue-${slug}.md`, expectedRevision,
      body: `---\ntracker_repo: ${repo}\n---\n${body}` });
    expect(result.status, result.stderr).toBe(0);
    const saved: { revision: string } = JSON.parse(result.stdout);
    return saved.revision;
  };
  const attempt = (op: string, ...args: string[]) => run(join(import.meta.dirname, "tracker-attempt.ts"), [op, subject, slug, ...args]);
  return { root, cwd, run, state, saveDraft, attempt };
}

it("resumes acknowledged filing without granting another create, even when later link-back conflicts", () => {
  const { state, saveDraft, attempt } = fixture();
  const draftRevision = saveDraft(null, "# Add retry budget\n");
  const begin = attempt("begin", repo, draftRevision);
  expect(begin.status, begin.stderr).toBe(0);
  const pending = JSON.parse(begin.stdout);
  expect(pending).toMatchObject({ state: "pending", action: "send-once", draftRevision, repo });

  // Offline fixture supplies the remote response; the script never calls a forge.
  const ack = attempt("ack", pending.revision, url);
  expect(ack.status, ack.stderr).toBe(0);
  const acknowledged = JSON.parse(ack.stdout);
  expect(acknowledged).toMatchObject({ state: "acknowledged", draftRevision, repo, issueNumber: 42, issueUrl: url, pendingRevision: pending.revision });
  expect(acknowledged.revision).not.toBe(pending.revision);

  const revisedDraft = saveDraft(draftRevision, "# Proposed replacement, not approved\n");
  const draftRef = { kind: "backlog", logicalName: `github-issue-${slug}.md` };
  expect(JSON.parse(state("read", { ...draftRef, revision: draftRevision }).stdout)).toBeNull();
  expect(JSON.parse(state("read", draftRef).stdout)).toMatchObject({ revision: revisedDraft, text: expect.stringContaining("not approved") });
  const resumed = JSON.parse(attempt("status").stdout);
  expect(resumed).toEqual({ ...acknowledged, approvedDraft: `---\ntracker_repo: ${repo}\n---\n# Add retry budget\n` });
  expect(resumed).not.toHaveProperty("action");
  expect(attempt("begin", repo, revisedDraft).stderr).toContain("do not create again");
  const audit = JSON.parse(state("list", { kind: "audit" }).stdout);
  expect(JSON.stringify(audit)).not.toContain("# Add retry budget");
  expect(JSON.parse(state("read", { kind: "audit", logicalName: `tracker-approval-${slug}.md`,
    revision: pending.approvalRevision }).stdout)).toBeNull();

  const ref = { kind: "backlog", logicalName: `items/${slug}.md` };
  const handoff = JSON.parse(state("write", { ...ref, body: "github_issue: null\n", expectedRevision: null }).stdout);
  const edited = JSON.parse(state("write", { ...ref, body: "note: concurrent handoff edit\ngithub_issue: null\n", expectedRevision: handoff.revision }).stdout);
  const staleLink = state("write", { ...ref, body: `github_issue: ${url}\n`, expectedRevision: handoff.revision });
  expect(staleLink.stderr).toContain("stale revision");
  expect(JSON.parse(attempt("status").stdout)).toEqual(resumed);
  expect(attempt("begin", repo, draftRevision).stderr).toContain("do not create again");
  const linked = state("write", { ...ref, body: `note: concurrent handoff edit\ngithub_issue: ${url}\n`, expectedRevision: edited.revision });
  expect(linked.status, linked.stderr).toBe(0);
  expect(JSON.parse(state("read", ref).stdout).text).toBe(`note: concurrent handoff edit\ngithub_issue: ${url}\n`);
  expect(JSON.parse(attempt("ack", pending.revision, url).stdout)).toEqual(acknowledged);
  expect(attempt("ack", pending.revision, url.replace("/42", "/43")).stderr).toContain("conflicting tracker acknowledgement");
});

it("fails closed if a send may have happened and rejects wrong-repo or stale-draft acknowledgement inputs", () => {
  const { root, saveDraft, attempt } = fixture("repo-files");
  const first = saveDraft(null, "# Unapproved draft\n");
  const approved = saveDraft(first, "# Approved draft\n");
  expect(attempt("begin", repo, first).stderr).toContain("approved draft is no longer current");
  expect(attempt("begin", "elsewhere/widgets", approved).stderr).toContain("does not match the approved draft");
  expect(JSON.parse(attempt("status").stdout)).toBeNull();
  const begin = attempt("begin", repo, approved);
  expect(begin.status, begin.stderr).toBe(0);
  const pending = JSON.parse(begin.stdout);
  expect(existsSync(join(root, ".context", subject, `tracker-approval-${slug}.md`))).toBe(false);
  const changed = saveDraft(approved, "# Changed after the claim\n");
  const resumed = JSON.parse(attempt("status").stdout);
  expect(resumed).toMatchObject({ state: "pending", revision: pending.revision, draftRevision: approved });
  expect(resumed.approvedDraft).toBe(`---\ntracker_repo: ${repo}\n---\n# Approved draft\n`);
  expect(resumed).not.toHaveProperty("action");
  expect(attempt("begin", repo, changed).stderr).toContain("do not create again");
  expect(attempt("ack", pending.revision, url.replace("offline/", "elsewhere/")).stderr).toContain("approved repository");
  expect(attempt("ack", first, url).stderr).toContain("revision changed");
  expect(JSON.parse(attempt("status").stdout)).toEqual(resumed);
});

it("keeps the approval checkout-private without releasing the branch-wide send claim", () => {
  const { root, cwd, run, saveDraft, attempt } = fixture("sqlite", true);
  const other = join(root, "other");
  execFileSync("git", ["clone", "-q", "--local", cwd, other]);
  // Give the two local checkouts the same project identity; neither contacts a remote.
  for (const checkout of [cwd, other]) {
    execFileSync("git", ["-C", checkout, "config", "remote.origin.url", "https://github.com/offline/widgets.git"]);
  }
  const draft = saveDraft(null, "# Approved only in the owning checkout\n");
  const begin = attempt("begin", repo, draft);
  expect(begin.status, begin.stderr).toBe(0);
  const pending = JSON.parse(begin.stdout);
  const foreign = (op: string, ...args: string[]) => run(join(import.meta.dirname, "tracker-attempt.ts"), [op, subject, slug, ...args], other);
  expect(foreign("status").stderr).toContain("approval snapshot is unavailable in this checkout");
  expect(foreign("ack", pending.revision, url).stderr).toContain("approval snapshot is unavailable in this checkout");
  expect(foreign("begin", repo, draft).stderr).toContain("already exists");
  expect(JSON.parse(attempt("status").stdout)).toMatchObject({ state: "pending", revision: pending.revision });
});

it("refuses new GitHub claims for a different configured tracker without preventing reconciliation", () => {
  const { cwd, saveDraft, attempt } = fixture();
  const draft = saveDraft(null, "# Approved issue body\n");
  mkdirSync(join(cwd, ".buck"));
  const config = join(cwd, ".buck/config.json");
  writeFileSync(config, '{"issue_tracker":"linear"}');
  expect(attempt("begin", repo, draft)).toMatchObject({
    status: 1, stdout: "", stderr: expect.stringContaining("issue_tracker: linear"),
  });
  expect(JSON.parse(attempt("status").stdout)).toBeNull();

  writeFileSync(config, '{"issue_tracker":"github"}');
  const { revision } = JSON.parse(attempt("begin", repo, draft).stdout);
  writeFileSync(config, '{"issue_tracker":"linear"}');
  expect(JSON.parse(attempt("status").stdout)).toMatchObject({ state: "pending", revision, repo });
  expect(JSON.parse(attempt("ack", revision, url).stdout)).toMatchObject({ state: "acknowledged", issueUrl: url });
});
