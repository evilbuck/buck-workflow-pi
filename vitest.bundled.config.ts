import { defineConfig } from "vitest/config";
import base from "./vite.config.ts";

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ["plugins/buck-workflow/skills/_shared/scripts/file-store.test.ts"],
  },
});
