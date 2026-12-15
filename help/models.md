### models

Open the model catalog, where you can refresh provider lists or hide and disable models.

**Usage**

`models`

`models left`

`models right`

**Use cases**

- Review models grouped by provider.
- Refresh provider lists and see the result in notifications.
- Hide and disable a model that should no longer be offered.

**Examples**

- `models` opens the catalog, or brings a docked catalog back to the center. The catalog is a singleton, so running it again focuses the open tab.
- `models left` docks it on the left; `models right` docks it on the right.

The catalog shows Model, Name, Harness, and actions. The right edge of the Model, Name, and Harness headings has a resize handle: hovering shows a horizontal resize cursor and an accent line, dragging widens that heading and its column in every row together, the heading name sets the minimum width, and widened columns scroll the table sideways. Widths last only while the tab stays open. A missing name uses the model id. Groups follow catalog order: Claude models appear under **Anthropic**, Codex under **OpenAI**, then the OpenCode groups in the order their prefixes first appear. OpenCode models are grouped under headings drawn from their id prefix, such as **OpenCode Zen**, **OpenCode Go**, **Google**, or **OpenAI**. A new prefix found by Refresh is added after the existing OpenCode groups. Hidden models are not shown. A disabled model that is not hidden stays visible but dimmed and cannot be deleted again. A duplicate id is accepted and both rows appear, but Delete changes only the first matching record.

Press **Refresh** in the metadata row beside the split and dock-cycle controls to update models from the configured providers. It is disabled and its icon spins while a refresh runs. Refresh queries the providers at the same time with a 30-second timeout each. The Codex and OpenCode commands are resolved from your interactive shell's PATH, the same way a harness tab finds them, with `node_modules/.bin` directories left out so an installed dependency cannot shadow the CLI you use in a terminal. A binary found only on the caller's `PATH` is still used, and an explicit path is left alone. OpenCode starts a standalone instance for the refresh and lists its models with the provider keys from your token files, such as `gemini-token` and `opencode-token`, as well as your exported variables. Codex runs `codex debug models`, keeps only entries whose `visibility` is `list`, and maps `slug` to the id and `display_name` to the name. Claude reads `GET https://api.anthropic.com/v1/models` using `ANTHROPIC_API_KEY`, or the `claude-token` file when no key is set. A notification starts with `Models refreshed:` when a provider was reached, or `Models not refreshed:` when none were. The catalog is written only when at least one provider was reached. Reached providers come first in the order Claude, Codex, then OpenCode, each as its visible count followed by nonzero additions and removals in parentheses, as in `codex 12 (+1 −2)`. Skipped or failed providers follow in that same order, then each OpenCode prefix not configured on this machine, in catalog order, as `<prefix> skipped: not configured in opencode.` A missing provider command reads `<harness> skipped: <binary> is not installed.` Other failures show the first line of the error.

OpenCode receives token-file keys under the same variables an agent outside a workspace receives, and a token file's value takes precedence over the same variable exported in Janissary's environment. The GitHub token and the web search keys are not passed. See [Tokens for agents](/user-documentation/advanced-agents/tokens).

Refresh updates only the providers it reached. It appends newly reported ids in provider order, updates names, keeps disabled and hidden flags on ids still listed, and drops ids a reached provider no longer reports. A provider it could not reach keeps its list, OpenCode prefixes this machine does not report are kept, and when no provider is reached Refresh writes nothing.

Refresh skips non-conversational models, including embeddings, text-to-speech, transcription, live-audio, image, video, and music models. A non-conversational id already in the catalog is dropped when its provider is reached, so the catalog heals itself.

Deleting a model opens a `Delete <model id>?` dialog whose confirmation button is labeled `Delete`. Confirming marks it disabled and hidden in `.janissary/known-models.json`; the row disappears, but the record stays in the file. An unavailable model remains in `roles.json`, where the Roles tab marks it `Not in the model catalog`. To restore a deleted model, clear its `disabled` and `hidden` flags in the override file.

If a confirmation is open for a model that became unavailable, Delete reports `no model "<harness> <id>"`. If saving the catalog fails, the notification reads `Could not write known-models.json at <path>.` and the catalog and open views stay unchanged. A model launch rejected by the catalog reads `Unknown model "<model>" for harness "<name>" — add it to known-models.json.`

A missing `.janissary/known-models.json` uses the bundled catalog without a warning. Invalid JSON uses it with `warning: .janissary/known-models.json is invalid JSON — using the bundled catalog`; content that is not an object of model-record lists uses it with `warning: .janissary/known-models.json is not an object of model-record lists — using the bundled catalog`.

Any other command argument is refused with `Usage: models [left|right]`.
