import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("OMP marketplace catalog", () => {
  it("declares evilbuck marketplace with buck-workflow-pi sourcing repo root", () => {
    const marketplace = JSON.parse(
      readFileSync(join(repoRoot, ".claude-plugin", "marketplace.json"), "utf8"),
    ) as {
      name: string;
      plugins: Array<{ name: string; source: string }>;
    };

    expect(marketplace.name).toBe("evilbuck");
    expect(marketplace.plugins).toContainEqual(
      expect.objectContaining({
        name: "buck-workflow-pi",
        source: "./",
      }),
    );
  });

  it("resolves package.json#omp paths for extensions, commands, and skills", () => {
    const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")) as {
      omp: {
        extensions: string[];
        commands: string[];
        skills: string[];
      };
    };

    expect(pkg.omp.extensions.length).toBeGreaterThan(0);
    expect(pkg.omp.commands.length).toBeGreaterThan(0);
    expect(pkg.omp.skills.length).toBeGreaterThan(0);

    for (const rel of [
      ...pkg.omp.extensions,
      ...pkg.omp.commands,
      ...pkg.omp.skills,
    ]) {
      expect(existsSync(resolve(repoRoot, rel)), rel).toBe(true);
    }
  });
});