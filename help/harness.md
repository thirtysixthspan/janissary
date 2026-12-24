### harness

Launch `claude`, `opencode`, or `codex` with optional settings. Workspace, browser, and auto-approval are enabled by default; auto-resume is enabled by default for `opencode` and `codex`. All three harnesses support `-y`/`--yes`, while only `opencode` and `codex` support `--auto-resume`. Launch clauses can appear in any order, but `with <prompt>` comes last. Bare `harness` opens the New harness dialog from a tab with a command line.

**Usage**

`harness`

`harness <claude|opencode|codex> [as <label>] [on <address>] [in group <name|id>] [-w|--workspace|--no-workspace] [--offline] [-y|--yes] [--no-auto-approve] [-b|--browser|--no-browser] [--no-mcp] [--no-memory] [--auto-resume|--no-auto-resume] [--model <name>] [--effort <level>] [--keep-alive <minutes>] [--keep-alive-limit <minutes>] [with <prompt>]`

`harness --role <name> [as <label>] [on <address>] [in group <name|id>] [-w|--workspace|--no-workspace] [--offline] [-y|--yes] [--no-auto-approve] [-b|--browser|--no-browser] [--no-mcp] [--no-memory] [--auto-resume|--no-auto-resume] [--keep-alive <minutes>] [--keep-alive-limit <minutes>] [with <prompt>]`

`harness capture <name>`

`harness transcript <name>`

**Use cases**

- Start a named harness in a new tab, with a disposable workspace by default.
- Launch on another host, choose a group or model, or change workspace, network, browser, and approval settings.
- Capture a harness tab's current screen or open its session transcript.

Codex trusts a workspace created for its harness session, so startup skips the directory trust question. The trust applies to that launch. With `--no-workspace`, Codex follows its usual trust rules for the existing checkout.

**Examples**

- `harness` opens the New harness dialog.
- `harness claude --no-workspace --no-auto-approve` starts Claude Code in the current project without automatic approval.
- `harness codex as reviewer on devbox in group Review --offline --no-browser -y --model gpt-5 --effort high with inspect the failing tests` starts Codex on `devbox` with the named settings and prompt.
- `harness capture reviewer` opens a screen capture from the harness tab labeled `reviewer`.
- `harness transcript reviewer` opens the session transcript from the harness tab labeled `reviewer`.

If the notifications feed shows `harness transcript failed`, the command can still open the part already saved. Live monitors keep receiving new entries.

The `--model` value must be enabled in the current catalog. Use `models` to review or refresh that catalog; a disabled or unknown model is refused with `Unknown model "<model>" for harness "<name>" — add it to known-models.json.`

In the New harness dialog, the **Role** selector is the first row and defaults to `(none)`, so the dialog behaves as before until a role is chosen. It offers only roles with at least one catalog-enabled entry, and it is disabled showing only `(none)` when no role qualifies; a role whose stored name contains whitespace is not offered, because the command it builds carries the name as one token after `--role`. Choosing a role disables Harness, Model, and Effort, clearing Model and Effort, and **Create** then submits `harness --role <name>` with the remaining toggles; choosing `(none)` re-enables Harness, Model, and Effort.

In the New harness dialog, the **Model** field accepts only a blank field for the default or an enabled model id of the selected harness. Other text disables **Create**, and Return does not launch. With the dropdown open, `Escape` closes only the dropdown and `Return` accepts the highlighted row; the field is disabled when the harness has no enabled models.

The **Effort** dropdown in the dialog offers a default, which adds no `--effort` flag, plus `low`, `medium`, `high`, `xhigh`, and `max`. For `opencode` it stays disabled until a model is chosen, because an opencode effort is the model's variant; on the command line, `harness opencode --effort <level>` without `--model` is refused with `OpenCode effort is a model variant and requires --model.`

`--auto-resume` is supported only by `opencode` and `codex`. Passing it to another harness is refused with `--auto-resume is only supported for the opencode and codex harnesses.`

`--keep-alive <minutes>` sets the keep-alive interval in whole minutes, 1 or more, and `--keep-alive-limit <minutes>` sets its limit; with no limit, keep-alive is unlimited. Both flags are available in the harness-name form and beside `--role`, and every harness accepts them. Values are read digits-only, so `5m`, `1e2`, and `+5` are bad values: a bad interval is refused with `--keep-alive must be a whole number of minutes, 1 or more.` and a bad limit with `--keep-alive-limit must be a whole number of minutes, 1 or more.` A limit with no interval is refused with `--keep-alive-limit requires --keep-alive.`, and a limit shorter than the interval with `--keep-alive-limit must be at least the --keep-alive interval.` Either flag with nothing after it gets `Usage: harness <claude|opencode|codex> --keep-alive <value>.` or the same line naming `--keep-alive-limit`.

MCP injection is on by default, giving the harness the Janissary MCP server connection. `--no-mcp` opts out. A launch with `--offline`, or one made while the local MCP server is not running, also gets no MCP config. Claude launches with MCP also get `CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS=0` and `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT=0`, so a call waiting on you stays in the foreground and is not abandoned after five idle minutes.

A harness launched with MCP also gets a fresh memory store id in `JANISSARY_MEMORY`, which every agent in that run shares. A harness launched on another host keeps its store on that host. `--no-memory` opts out and leaves MCP on, and so does the **Memory** checkbox in the New harness dialog, which follows **MCP server**. Memory needs MCP, so a launch without MCP gets no store id either.

Every harness launch also gets `JANISSARY_HARNESS`, holding its harness name, so a command in the tab can tell which harness it's running under. `JANISSARY_MODEL` and `JANISSARY_EFFORT` are set only when the launch gave `--model` or `--effort`, so a launch on the default model or effort leaves the matching variable unset. All three are set with `--no-mcp` and `--offline` too, and on another host. A harness never inherits them from the process that started it. The Codex configuration that `janus init` installs passes them to the commands Codex runs.

Codex pre-approves calls to Janissary's MCP tools by default, including with `--no-auto-approve`.
