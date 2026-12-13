# Select a connector for a checkout

Choose the code host or issue tracker Buck uses for a project or for your checkout.

## Steps

1. Open a terminal at the project checkout root. Set `BUCK_SHARED_DIR` to the absolute path of the installed Buck `_shared` skill directory that contains `scripts/config.ts`.
2. For a personal override, add `/.buck/config.local.json` to the project's Git ignore rules before creating the file. Confirm that `git check-ignore .buck/config.local.json` prints `.buck/config.local.json`.
3. Set the selector in `.buck/config.json` for the project or in `.buck/config.local.json` for your checkout. For example, use `{"issue_tracker":"linear"}` to select Linear. Preserve existing keys and keep both files free of credentials. Use the supported keys and values in the [connector configuration reference](../../skills/_shared/connectors/config-keys.md).
4. **Eat:** Run `bun "$BUCK_SHARED_DIR/scripts/config.ts" get issue_tracker` from the checkout root. If you changed the code host, use `get code_host`. The command prints the selected value as JSON, such as `"linear"`. The local value takes precedence over the shared value, and an omitted selector defaults to `"github"` for either key. The command reads local configuration only.

Install and sign in to the tool required by your selected adapter before using it. Buck stops if the selected adapter is unavailable. The `logs` selector is reserved for the connector contract.
