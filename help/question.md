### question

Open an answer panel for a free-text question, a one-click approval, or a single choice from described options.

**Usage**

`question ask "<question>"`

`question approve "<question>" <option> ...`

`question choose "<question>" [--default <label>] <option> [--description <text>] ...`

**Use cases**

- Ask someone to provide a written answer.
- Ask someone to choose from a set of options.
- Ask someone to pick one described option, with one preselected as the default.

**Examples**

- `question ask "Should this change ship?"` opens a free-text answer panel.
- `question approve "Choose a release" stable beta` opens an option-button panel.
- `question choose "Choose a release" --default stable stable --description "Stable release" beta` opens a single-select panel with stable selected.

An agent uses these commands from a final fenced block whose info string is `janissary`: exactly one `question` command in the block opens the panel, while a bare final line is prose that ends the turn and zero or more than one command in the block draws the shared correction.

**MCP tool**

A harness calls `question` through the [local MCP server](/user-documentation/advanced-agents/mcp-server) instead of typing the command. It passes `tab`, `kind`, `question`, `options`, and `defaultOption`. `kind` is `ask`, `approve`, or `choose`. For `approve`, `options` is a list of strings. For `choose`, `options` is a list of objects with a `label` and an optional `description`, and `defaultOption` names one label exactly. The tool returns the chosen label or the typed answer, and **Cancel** returns `Question cancelled.`

A refused call opens no panel and returns one of these exact texts:

- `No tab named "<tab>".`
- `kind must be "ask", "approve", or "choose".`
- `question must not be empty.`
- `approve needs at least one option.`
- `options must be a list of strings.`
- `Invalid choice question.`
