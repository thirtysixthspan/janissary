# Models tab

The Models tab shows the effective model catalog by provider. It reads the catalog and refresh state from the host's `models` topic, so a Delete or completed Refresh updates every open Models view and the other model consumers without restarting Janissary.

### Command and layout

`models` opens or focuses the singleton Models tab. `models left` and `models right` dock it in the named sidebar. Running bare `models` while it is docked returns it to the center. Any other argument is refused with `Usage: models [left|right]`.

The center table has Model, Name, Harness, and actions columns. The right edge of the Model, Name, and Harness headings has a resize handle. Hovering over it shows a horizontal resize cursor and an accent line. Dragging it changes the width of that heading and its column in every row together; the line thickens during the drag and returns to its hover or idle appearance on release or cancellation. A heading's name sets its column's minimum width. Widening columns past the tab makes the table scroll sideways. Resized widths last while the tab stays open, including through Refresh and Delete, and are not saved. Docked rows stack the model id and its actions above the name and harness. A missing model name falls back to the id. The Refresh action is in the metadata row beside the host split or dock-cycle control. While a refresh is active, the Refresh icon spins and the button is disabled. A refresh starts only when the user presses the button.

Models are grouped in catalog order. The `claude` group is headed `Anthropic`; `codex` is headed `OpenAI`. OpenCode ids are grouped by the prefix before `/`: `opencode` is headed `OpenCode Zen`, `opencode-go` is headed `OpenCode Go`, `google` is headed `Google`, and `openai` is headed `OpenAI`. An OpenCode id without `/` uses the `opencode` prefix and `OpenCode Zen` heading. Any other prefix is shown as its raw heading. A new prefix appears after existing OpenCode groups when Refresh appends it. The two `OpenAI` groups remain distinct by their Harness column.

Hidden records do not appear in the Models tab. Disabled records stay visible, are dimmed, and have no Delete control. An empty visible catalog reads `No models` without column headings.

### Catalog file and changes

The bundled catalog is `known-models.json` at the repository root. A project override at `.janissary/known-models.json` replaces it wholesale. `janus init` installs a copy of the bundled catalog as that override when the project has none, so the project keeps those models when a later release changes the bundled catalog, until a refresh or a hand edit updates the file. Missing or invalid overrides use the bundled catalog with the warning described in [Harness Tab](harness.md#what-the-bundled-catalog-holds). The file maps harness names to ordered model records containing an `id`, an optional `name`, and optional `disabled` and `hidden` flags.

Each record is validated independently; duplicate ids are not rejected. Duplicate rows can appear, and Delete addresses the first matching record.

The catalog is re-read when `models` runs, at the start of Delete and Refresh, and whenever the roles tab reads the catalog (see [[roles]]). Hand edits therefore take effect at the next of those actions; this version does not watch the file continuously. A read that finds a changed catalog replaces the in-memory value and updates open consumers.

### Delete

Deleting asks first through `ConfirmDialog`, with title `Delete <model id>?` and button `Delete`. Confirming sets both `disabled` and `hidden` to `true` on the record and writes the complete effective catalog to the project override. The record is never removed. A deleted model cannot be restored in the tab; clear its flags in `.janissary/known-models.json` by hand.

Delete is available only for a visible, enabled record. If the record became unknown, hidden, or disabled while its confirmation dialog was open, the manager refuses the action with `no model "<harness> <id>"`. The Models tab shows the refusal in a dismissible `Delete failed:` alert after the confirmation closes. A write failure is reported through the refresh notification instead of as a refusal.

### Refresh

Refresh queries the providers concurrently, with a 30-second timeout for each source. The Codex and OpenCode commands are resolved from the user's interactive-shell PATH — the same lookup a harness tab uses — with `node_modules/.bin` directories removed, so a dependency bundled with Janissary or installed in a project cannot shadow the CLI the user runs in a terminal. A binary found only on the caller's PATH is still used, and an explicit path is left alone.

- **OpenCode** lists its models through a standalone instance started for each refresh, and reads one `<provider>/<model>` id per line. It keeps every reported provider. OpenCode lists only providers configured on the current machine. A provider key kept in a project or home token file counts as configured: OpenCode receives those keys under the variables an agent outside a workspace receives, and a token file's value takes precedence over the same variable exported in the Janissary process's environment. The GitHub token and the search keys are not passed.
- **Codex** runs `codex debug models`. It keeps entries whose `visibility` is `list`, maps `slug` to `id`, and maps `display_name` to `name`.
- **Claude** lists pages from `GET https://api.anthropic.com/v1/models`, mapping `id` and `display_name` to the corresponding record fields. It authenticates with `ANTHROPIC_API_KEY` when that is set. Otherwise it uses the `claude-token` credential as a bearer token. Without either, the Claude provider is skipped. A rejected token is reported as a failure, not a skip.

The merge syncs each reached provider. It appends new ids in provider order, updates fetched names, retains flags on listed ids, and drops ids that a reached provider no longer reports. A provider that could not be reached keeps its existing list. OpenCode prefixes already in the catalog but not reported by this machine are treated as unconfigured and kept unchanged. If no harness was reached, Refresh writes nothing.

Non-conversational ids are never added during the merge: embeddings, text-to-speech, transcription, live-audio, image, video, and music models reported by a provider are skipped. A non-conversational id already in the catalog is dropped by the refresh that reaches its harness, so a catalog polluted by an earlier refresh heals itself. The same rule keeps these ids out of the bundled catalog.

Refresh reports one line in the notifications feed through the `models-refresh` event. The event has its own default-on toggle, bypasses focus suppression, and uses the success alert default; see [Notifications](notifications.md). When at least one harness was reached, the line starts `Models refreshed:`. Otherwise it starts `Models not refreshed:`. Reached harnesses come first in the order Claude, Codex, OpenCode. Each shows its visible count after merge, followed by nonzero added and removed counts in parentheses. Skipped or failed harnesses follow in that same order, then each unreported OpenCode prefix in catalog order as `<prefix> skipped: not configured in opencode.`.

Examples:

- `Models refreshed: codex 12 (+1 −2), opencode 29 (+3). claude skipped: neither ANTHROPIC_API_KEY nor claude-token is set.`
- `Models not refreshed: claude skipped: neither ANTHROPIC_API_KEY nor claude-token is set. codex failed: timed out after 30 s. google skipped: not configured in opencode.`

A missing CLI reads `<harness> skipped: <binary> is not installed.` A timeout reads `<harness> failed: timed out after 30 s.` Other failures use the first line of the error. A failed catalog write reports `Could not write known-models.json at <path>.` and leaves the file and in-memory catalog unchanged.

The Models view receives manager changes through the `models` topic, whose data contains visible groups and the `refreshing` flag. The Refresh result notification is separate from the topic delivery, so the icon stops spinning when the manager clears the flag and every open Models view repaints from the updated catalog.
