import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import {
  embedLocalImageAsDataUri,
  summarizeQaManifest,
  UiManifestError,
  validateQaManifest,
  validateWalkManifest,
  type QaManifest,
  type WalkManifest,
} from "./qa-manifest.js";
import { renderQaHtml, renderWalkMarkdown } from "./render-qa-html.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=",
  "base64",
);

const temps: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "buck-ui-qa-"));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length > 0) {
    const dir = temps.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function validQaManifest(): QaManifest {
  return {
    title: "Checkout visual QA",
    target: "http://127.0.0.1:4173",
    mode: "criteria",
    generatedAt: "2026-12-12T20:00:00Z",
    checks: [
      {
        id: "chk-1",
        title: "Primary CTA enables after form fill",
        verdict: "Pass",
        retries: 0,
        notes: "Button enabled and submitted cleanly.",
        evidence: [{ kind: "screenshot", label: "CTA enabled", dataUri: "data:image/png;base64,AAAA" }],
      },
      {
        id: "chk-2",
        title: "Mobile header wraps without clipping",
        verdict: "Pass with observations",
        retries: 0,
        notes: "Header stays readable at 390px.",
        observations: ["Secondary badge sits 2px close to the right edge."],
        evidence: [{ kind: "log", label: "Computed rects", inlineText: "header width=390 overflow=0" }],
      },
      {
        id: "chk-3",
        title: "Empty submit shows inline error",
        verdict: "Fail",
        retries: 2,
        notes: "Error banner never appeared across 2 fresh-start retries.",
        evidence: [{ kind: "console", label: "Console trace", inlineText: "TypeError: banner is null" }],
      },
      {
        id: "chk-4",
        title: "SSO callback redirect",
        verdict: "Not run",
        retries: 0,
        notes: "Blocked: staging IdP credentials unavailable.",
        evidence: [],
      },
    ],
  };
}

describe("validateQaManifest", () => {
  it("accepts a valid manifest covering all four verdicts", () => {
    const manifest = validateQaManifest(validQaManifest());
    expect(manifest.checks).toHaveLength(4);
    expect(summarizeQaManifest(manifest)).toEqual({
      pass: 1,
      passWithObservations: 1,
      fail: 1,
      notRun: 1,
      total: 4,
      overall: "fail",
    });
  });

  it("rejects Pass without screenshot or log evidence", () => {
    const bad = validQaManifest();
    bad.checks[0].evidence = [];
    expect(() => validateQaManifest(bad)).toThrow(UiManifestError);
    expect(() => validateQaManifest(bad)).toThrow(/evidence/i);
  });

  it("rejects Pass with observations without evidence", () => {
    const bad = validQaManifest();
    bad.checks[1].evidence = [{ kind: "screenshot", label: "Empty proof" }];
    expect(() => validateQaManifest(bad)).toThrow(/evidence/i);
  });

  it("rejects Fail with fewer than 2 fresh-start retries", () => {
    const bad = validQaManifest();
    bad.checks[2].retries = 1;
    expect(() => validateQaManifest(bad)).toThrow(/retries/i);
  });

  it("rejects unknown verdicts and duplicate check ids", () => {
    const badVerdict = validQaManifest();
    (badVerdict.checks[0] as { verdict: string }).verdict = "Approved";
    expect(() => validateQaManifest(badVerdict)).toThrow(/verdict/i);

    const dup = validQaManifest();
    dup.checks[1].id = dup.checks[0].id;
    expect(() => validateQaManifest(dup)).toThrow(/duplicate/i);
  });

  it("computes overall status across pass, pass_with_observations, and incomplete", () => {
    const base = validQaManifest();
    expect(summarizeQaManifest({ ...base, checks: [base.checks[0]] }).overall).toBe("pass");
    expect(summarizeQaManifest({ ...base, checks: [base.checks[0], base.checks[1]] }).overall).toBe(
      "pass_with_observations",
    );
    expect(summarizeQaManifest({ ...base, checks: [base.checks[0], base.checks[3]] }).overall).toBe("incomplete");
  });
});

describe("validateWalkManifest", () => {
  it("accepts objective tour and before/after diff manifests", () => {
    const walk: WalkManifest = {
      title: "Settings drawer tour",
      target: "http://127.0.0.1:4173/settings",
      mode: "changes",
      generatedAt: "2026-12-12T20:00:00Z",
      frames: [
        {
          id: "frame-1",
          label: "Drawer open",
          beforePath: "before-drawer.png",
          afterPath: "after-drawer.png",
          note: "Drawer displays two theme toggles and a save button.",
          worthALook: "Toggle label wraps to two lines on narrow width.",
        },
      ],
    };
    expect(validateWalkManifest(walk).frames).toHaveLength(1);
    const md = renderWalkMarkdown(walk);
    expect(md).toContain("Drawer open");
    expect(md).toContain("before-drawer.png");
    expect(md).toContain("after-drawer.png");
    expect(md).toContain("Worth a look");
    expect(md).toContain("/b-qa");
  });

  it("rejects Pass/Fail verdict fields on walk-ui manifests", () => {
    const bad = {
      title: "Bad walk",
      target: "http://127.0.0.1:4173",
      mode: "tour",
      generatedAt: "2026-12-12T20:00:00Z",
      frames: [{ id: "f1", label: "Home", path: "home.png", note: "Looks fine.", verdict: "Pass" }],
    };
    expect(() => validateWalkManifest(bad)).toThrow(/non-judgmental|verdict/i);
  });
});

describe("embedLocalImageAsDataUri and renderQaHtml", () => {
  it("rejects unsafe or non-media dataUri values", () => {
    for (const badUri of [
      "https://evil.example/leak.png",
      "javascript:alert(1)",
      "file:///etc/passwd",
      "data:image/svg+xml,<svg onload=alert(1)>",
    ]) {
      const m = validQaManifest();
      m.checks[0].evidence = [{ kind: "screenshot", label: "Bad", dataUri: badUri }];
      expect(() => validateQaManifest(m), badUri).toThrow(UiManifestError);
    }

    const nonMedia = validQaManifest();
    nonMedia.checks[0].evidence = [
      { kind: "log", label: "Log with URI", dataUri: "data:image/png;base64,AAAA" },
    ];
    expect(() => validateQaManifest(nonMedia)).toThrow(/only permitted on screenshot or gif/i);
  });

  it("embeds local PNG images inside allowedRoot and blocks traversal, symlinks, and missing files with UiManifestError", () => {
    const parent = makeTempDir();
    const dir = join(parent, "capture");
    mkdirSync(dir);
    writeFileSync(join(dir, "01-home.png"), TINY_PNG);
    writeFileSync(join(dir, "..dot-prefix.png"), TINY_PNG);
    const outsideReal = join(parent, "secret.png");
    writeFileSync(outsideReal, TINY_PNG);
    symlinkSync(outsideReal, join(dir, "escape-link.png"));

    expect(embedLocalImageAsDataUri("01-home.png", dir).startsWith("data:image/png;base64,")).toBe(true);
    expect(embedLocalImageAsDataUri("..dot-prefix.png", dir).startsWith("data:image/png;base64,")).toBe(true);

    // Nonexistent lexical traversal must fail containment before fs stat (no existence oracle)
    expect(() => embedLocalImageAsDataUri("../nonexistent.png", dir)).toThrow(UiManifestError);
    expect(() => embedLocalImageAsDataUri("../nonexistent.png", dir)).toThrow(/escapes allowed capture root/i);
    // Existing file outside capture root
    expect(() => embedLocalImageAsDataUri("../secret.png", dir)).toThrow(UiManifestError);
    expect(() => embedLocalImageAsDataUri("../secret.png", dir)).toThrow(/escapes allowed capture root/i);
    // Symlink inside root escaping outside root
    expect(() => embedLocalImageAsDataUri("escape-link.png", dir)).toThrow(UiManifestError);
    expect(() => embedLocalImageAsDataUri("escape-link.png", dir)).toThrow(/escapes allowed capture root/i);
    // Missing file inside root wraps ENOENT in UiManifestError
    expect(() => embedLocalImageAsDataUri("missing.png", dir)).toThrow(UiManifestError);
    expect(() => embedLocalImageAsDataUri("missing.png", dir)).toThrow(/not found/i);
  });

  it("renders self-contained, XSS-escaped, filterable HTML with embedded images", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, "01-cta.png"), TINY_PNG);
    const manifest = validQaManifest();
    manifest.title = "QA <script>alert(1)</script>";
    manifest.checks[0].evidence = [{ kind: "screenshot", label: "CTA <b>shot</b>", path: "01-cta.png" }];

    const html = renderQaHtml(manifest, { baseDir: dir, embedImages: true });
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("QA &lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("data:image/png;base64,");
    expect(html).toContain('data-filter="Pass"');
    expect(html).toContain('data-filter="Pass with observations"');
    expect(html).toContain('data-filter="Fail"');
    expect(html).toContain('data-filter="Not run"');
    expect(html).not.toMatch(/<script\s+src=/i);
    expect(html).not.toMatch(/<link\s+rel=["']stylesheet/i);
  });

  it("runs render-qa-html.ts CLI end-to-end", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, "01-shot.png"), TINY_PNG);
    const manifest = validQaManifest();
    manifest.checks[0].evidence = [{ kind: "screenshot", label: "Shot", path: "01-shot.png" }];
    const inPath = join(dir, "qa-manifest.json");
    const outPath = join(dir, "qa-report.html");
    writeFileSync(inPath, JSON.stringify(manifest, null, 2));

    const run = spawnSync("bun", [join(HERE, "render-qa-html.ts"), inPath, outPath], {
      cwd: dir,
      encoding: "utf8",
    });
    expect(run.status, run.stderr).toBe(0);
    const summary = JSON.parse(run.stdout);
    expect(summary).toMatchObject({ total: 4, pass: 1, fail: 1, overall: "fail" });
    const html = readFileSync(outPath, "utf8");
    expect(html).toContain("data:image/png;base64,");
  });

  it("renders tour-mode walk markdown without diff table and respects --no-embed and invalid CLI usage", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, "01-home.png"), TINY_PNG);
    writeFileSync(join(dir, "notes.txt"), "not an image");
    expect(() => embedLocalImageAsDataUri("notes.txt", dir)).toThrow(/Unsupported image extension/i);

    const tour: WalkManifest = {
      title: "Home tour",
      target: "http://127.0.0.1:4173",
      mode: "tour",
      generatedAt: "2026-12-12T20:00:00Z",
      frames: [{ id: "f1", label: "Home", path: "01-home.png", note: "Hero heading and two CTA buttons." }],
    };
    const md = renderWalkMarkdown(tour);
    expect(md).toContain("### Home");
    expect(md).toContain("![Home](01-home.png)");
    expect(md).not.toContain("Worth a look");

    const manifest = validQaManifest();
    manifest.checks[0].evidence = [{ kind: "screenshot", label: "Unembedded", path: "01-home.png" }];
    const unembeddedHtml = renderQaHtml(manifest, { baseDir: dir, embedImages: false });
    expect(unembeddedHtml).toContain("screenshot: Unembedded (01-home.png)");
    expect(unembeddedHtml).not.toContain("data:image/png;base64,");

    const badCli = spawnSync("bun", [join(HERE, "render-qa-html.ts")], { cwd: dir, encoding: "utf8" });
    expect(badCli.status).toBe(1);
    expect(badCli.stderr).toContain("Usage:");

    // Walk CLI mode and Markdown pipe/newline escaping
    const walkIn = join(dir, "walk-manifest.json");
    const walkOut = join(dir, "walk-summary.md");
    const walkWithPipes: WalkManifest = {
      title: "Escaped walk",
      target: "http://127.0.0.1:4173",
      mode: "light",
      generatedAt: "2026-12-12T20:00:00Z",
      frames: [
        {
          id: "f1",
          label: "Header | Nav",
          beforePath: "before.png",
          afterPath: "after.png",
          note: "Line 1\nLine 2 | pipe",
        },
      ],
    };
    writeFileSync(walkIn, JSON.stringify(walkWithPipes));
    const walkRun = spawnSync("bun", [join(HERE, "render-qa-html.ts"), "--walk", walkIn, walkOut], {
      cwd: dir,
      encoding: "utf8",
    });
    expect(walkRun.status, walkRun.stderr).toBe(0);
    const walkMd = readFileSync(walkOut, "utf8");
    expect(walkMd).toContain("Header \\| Nav");
    expect(walkMd).toContain("Line 1 Line 2 \\| pipe");
  });

  it("rejects malformed QA and walk manifest shapes", () => {
    expect(() => validateQaManifest(null)).toThrow(UiManifestError);
    expect(() => validateQaManifest({ title: "x", target: "y", mode: "bad", generatedAt: "z", checks: [] })).toThrow(
      /Invalid QA mode/i,
    );
    expect(() => validateQaManifest({ title: "x", target: "y", mode: "smoke", generatedAt: "z", checks: [] })).toThrow(
      /non-empty checks/i,
    );
    const badKind = validQaManifest();
    (badKind.checks[0].evidence[0] as { kind: string }).kind = "vibe";
    expect(() => validateQaManifest(badKind)).toThrow(/unsupported evidence kind/i);

    expect(() => validateWalkManifest(null)).toThrow(UiManifestError);
    expect(() => validateWalkManifest({ title: "x", target: "y", mode: "tour", generatedAt: "z", overall: "pass", frames: [] })).toThrow(
      /non-judgmental/i,
    );
    expect(() => validateWalkManifest({ title: "x", target: "y", mode: "bad", generatedAt: "z", frames: [] })).toThrow(
      /Invalid walk mode/i,
    );
    expect(() => validateWalkManifest({ title: "x", target: "y", mode: "tour", generatedAt: "z", frames: [] })).toThrow(
      /non-empty frames/i,
    );
    expect(() =>
      validateWalkManifest({
        title: "x",
        target: "y",
        mode: "tour",
        generatedAt: "z",
        frames: [{ id: "f1", label: "Home", note: "Missing path" }],
      }),
    ).toThrow(/beforePath and afterPath/i);
  });
});
