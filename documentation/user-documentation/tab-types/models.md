# Models

Use `models` to review the models your project can launch, refresh provider lists, or disable a model you no longer want to offer.

```
models
models left
models right
```

Bare `models` opens the catalog in the center, or returns a docked catalog there. The catalog is a singleton, so running `models` again focuses the open tab instead of opening a second one. Add `left` or `right` to dock it in a sidebar. See [Tabs in depth](/user-documentation/in-depth/tabs#docking-tabs-in-a-sidebar) for how sidebars work.

<img class="agent-float" src="/agents/ahmed-south-east.png" alt="" />

## Browse the catalog

Models are grouped by provider under a friendly heading and follow catalog order: Claude models appear under **Anthropic**, Codex models under **OpenAI**, and the OpenCode groups follow in the order their prefixes first appear. OpenCode models are split by the prefix before the `/` in their id: `opencode` appears under **OpenCode Zen**, `opencode-go` under **OpenCode Go**, `google` under **Google**, and `openai` under **OpenAI**. An OpenCode id with no `/` uses **OpenCode Zen**, and any other prefix becomes its own heading. The two **OpenAI** groups stay separate; the Harness column tells them apart. When Refresh finds a new prefix, its group appears after the existing OpenCode groups.

The table shows the model id, its display name, the harness that uses it, and its actions. Missing names fall back to the model id. In a docked catalog, each row stacks its id and actions above its name and harness. If no models are visible, the catalog reads `No models` without column headings.

Drag the right edge of the **Model**, **Name**, or **Harness** heading to widen its column. Hovering over the edge shows a horizontal resize cursor and an accent line; the line thickens while you drag, and the heading and every row's cell change width together. The heading name sets the minimum width, widened columns scroll the table sideways, and your widths last only while the tab stays open. Refresh and Delete keep them, but Janissary does not save them.

## Refresh provider lists

Press **Refresh** in the metadata row, beside the split and dock-cycle controls, to fetch the latest models from the providers configured on your machine. The button is disabled and its icon spins while the refresh runs. When it finishes, the catalog updates and a line appears in the [notifications](/user-documentation/tab-types/notifications) feed, even when it is closed. The line is attributed to the open Models tab, or to `models` when the tab is closed.

<img class="agent-float left" src="/agents/tahir-south.png" alt="" />

Refresh queries the providers at the same time and waits up to 30 seconds for each. The Codex and OpenCode commands are resolved from your interactive shell's `PATH`, with `node_modules/.bin` directories removed. A binary found only on the caller's `PATH` is still used, and an explicit path is left alone. OpenCode starts a standalone instance for the refresh and reads one `<provider>/<model>` id per line. A key saved in a token file counts as configured, so a `gemini-token` file lists Google models without exporting a variable. Codex runs `codex debug models`, keeps only entries whose `visibility` is `list`, and uses `slug` as the model id and `display_name` as the name. Claude reads pages from `GET https://api.anthropic.com/v1/models` with `ANTHROPIC_API_KEY`. When that variable is not set, it uses the `claude-token` file instead; without either, Claude is skipped.

OpenCode gets the keys from your token files under the same variables an agent outside a workspace receives. When one of those variables is also exported in Janissary's environment, the token file wins. The GitHub token and the web search keys are not passed. See [Tokens for agents](/user-documentation/advanced-agents/tokens) for where to save each key.

Refresh updates only the providers it reached. For each one, it adds newly reported models in the order the provider lists them, updates names from the fetched list, keeps the disabled and hidden flags on models still listed, and drops models that provider no longer reports. A provider Refresh could not reach keeps its current list, and OpenCode prefixes this machine does not report are kept as they are. If no provider is reached, Refresh writes nothing.

Refresh skips models that are not for conversation, such as embeddings, text-to-speech, transcription, live-audio, image, video, and music models. When one of those ids is already in your catalog, the refresh that reaches its provider drops it, so a catalog an earlier refresh filled with such a model heals itself.

The notification starts with `Models refreshed:` when at least one provider was reached, or `Models not refreshed:` when none were. Reached providers come first in the order Claude, Codex, then OpenCode. Each shows its visible model count and nonzero additions or removals in parentheses, as in `codex 12 (+1 −2)`. Skipped or failed providers follow in that same order, then each OpenCode prefix this machine does not report, in catalog order, as `<prefix> skipped: not configured in opencode.`

If Claude is skipped because neither an API key nor a `claude-token` file is available, the line says `claude skipped: neither ANTHROPIC_API_KEY nor claude-token is set.` A token the server rejects shows as a Claude failure, not a skip. If a provider's command is missing, the line says `<harness> skipped: <binary> is not installed.` A provider timeout says `<harness> failed: timed out after 30 s.` Any other failure shows the first line of the error. A failed catalog write says `Could not write known-models.json at <path>.` and leaves the saved file, the in-memory catalog, and the open views as they were before the attempted write.

## Delete a model

Use the trash button on a visible, enabled row. A `Delete <model id>?` dialog asks you to confirm; its confirmation button is labeled `Delete`. Confirming sets `disabled` and `hidden` to `true` on that model; it does not remove the record. Janissary writes the effective catalog to the project's `.janissary/known-models.json`, creating the file when needed. If two records share an id, Delete changes only the first one and leaves the duplicate as it was.

A model you delete is no longer offered for that harness. Its saved role entry remains, marked `Not in the model catalog`. To restore it, clear its `disabled` and `hidden` flags in `.janissary/known-models.json` by hand. If a model became unavailable while its confirmation was open, the tab shows a dismissible alert such as `Delete failed: no model "<harness> <id>"` and leaves the file unchanged. If the catalog write fails, the notifications feed shows `Could not write known-models.json at <path>.` and the model stays enabled in the tab.

## Edit a project catalog

The bundled `known-models.json` supplies the starting catalog. A project file at `.janissary/known-models.json` replaces the bundled catalog for that project. [`janus init`](/user-documentation/workflows/creating-a-new-project#scaffold-the-project) installs one with the bundled models if the project has none. After that, new models reach the project when you refresh or edit the file, not when you update Janissary. It maps harness names to ordered model records; each record has an `id` and can have a `name`, `disabled`, or `hidden` field. Each record is checked on its own, so a duplicate id is accepted and both rows appear in the catalog.

Hand edits take effect the next time you run `models`, confirm a Delete, or start a Refresh. Janissary does not watch the file continuously.

<img class="agent-float" src="/agents/fariz-south.png" alt="" />

If the override file is missing, Janissary uses the bundled catalog without a warning. If it exists but is not valid JSON, Janissary uses the bundled catalog and prints `warning: .janissary/known-models.json is invalid JSON — using the bundled catalog`. If the JSON is not an object whose values are lists of model records, it prints `warning: .janissary/known-models.json is not an object of model-record lists — using the bundled catalog`. After either kind of invalid file, the next Delete or Refresh writes the bundled catalog plus the requested change to the override.
