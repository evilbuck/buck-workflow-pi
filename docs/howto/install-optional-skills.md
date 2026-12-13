# Install optional skills

Opt in to Buck Workflow extras such as `manage-herdr-panes` and `product-tour`.
Use the root of a durable Buck Workflow checkout and Bun 1.4 or later.

## Steps

1. Preview the links for your harness. This example targets Claude Code; use
   `opencode`, `grok`, or `agy` instead if appropriate. Check the proposed
   destinations and that the extra links point into this checkout's `extras/`.

   ```bash
   bun scripts/install.ts --harness claude --dry-run --extras
   ```

2. Install the previewed links for the same harness.

   ```bash
   bun scripts/install.ts --harness claude --extras
   ```

3. **Eat:** Run the read-only check for the same harness. Expect exit `0` and
   `OK — every managed surface resolves to this checkout.`

   ```bash
   bun scripts/install.ts --harness claude --verify --extras
   ```

Extras add skills on all four of these harnesses. Only Claude Code, OpenCode,
and Grok Build also get extra commands. A later run without `--extras` neither
checks nor removes the extra links.
