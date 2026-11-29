### question

Open an answer panel for a free-text question, a one-click approval, a single choice from described options, or a multi-select choice of several described options.

**Usage**

`question ask "<question>"`

`question approve "<question>" <option> ...`

`question choose "<question>" [--default <label>] <option> [--description <text>] ...`

`question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...`

**Use cases**

- Ask someone to provide a written answer.
- Ask someone to choose from a set of options.
- Ask someone to pick one described option, with one preselected as the default.
- Ask someone to check several described options at once, with optional preselected defaults and a cap on how many they can check.

**Examples**

- `question ask "Should this change ship?"` opens a free-text answer panel.
- `question approve "Choose a release" stable beta` opens an option-button panel.
- `question choose "Choose a release" --default stable stable --description "Stable release" beta` opens a single-select panel with stable selected.
- `question pick "Choose chapters" --max 2 --default intro intro --description "Introduction" conclusion --description "Conclusion"` opens a multi-select checkbox panel with intro checked and a cap of two.

An agent uses these commands from a final fenced block whose info string is `janissary`: exactly one `question` command in the block opens the panel, while a bare final line is prose that ends the turn and zero or more than one command in the block draws the shared correction.

**MCP tool**

A harness calls `question` through the [local MCP server](/user-documentation/advanced-agents/mcp-server) instead of typing the command. It passes `tab`, `kind`, `question`, `options`, and `defaultOption`, plus `defaultOptions` and `max` for `pick`. Supply `tab` as the harness's own tab label from its `JANISSARY_TAB` environment variable, so the first call opens the question on the right tab without guessing a name. `kind` is `ask`, `approve`, `choose`, or `pick`. For `approve`, `options` is a list of strings. For `choose`, `options` is a list of objects with a `label` and an optional `description`, and `defaultOption` names one label exactly. For `pick`, `options` uses the same objects, `defaultOptions` is a list of labels to preselect, and `max` is a whole number that caps how many labels can be checked. The tool returns the chosen label or the typed answer, and **Cancel** returns `Question cancelled.` For `pick`, checked labels reach the agent as compact JSON array text such as `["Intro","Conclusion"]`, while a typed alternative reaches it as plain text.

A refused call opens no panel and returns one of these exact texts:

- `No tab named "<tab>".`
- `kind must be "ask", "approve", "choose", or "pick".`
- `question must not be empty.`
- `approve needs at least one option.`
- `options must be a list of strings.`
- `Invalid choice question.`
- `Invalid pick question.`
