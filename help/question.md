### question

Open an answer panel for a free-text question, a one-click approval, a single choice from described options, a multi-select choice of several described options, or a batch of several questions stepped through in one panel.

**Usage**

`question ask "<question>"`

`question approve "<question>" <option> ...`

`question choose "<question>" [--default <label>] <option> [--description <text>] ...`

`question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...`

`question batch --id <id> <kind> "<question>" ... [--id <id> ...]`

**Use cases**

- Ask someone to provide a written answer.
- Ask someone to choose from a set of options.
- Ask someone to pick one described option, with one preselected as the default.
- Ask someone to check several described options at once, with optional preselected defaults and a cap on how many they can check.
- Ask several questions in one panel, stepping through them one at a time and getting one answer object keyed by each question's id.

**Examples**

- `question ask "Should this change ship?"` opens a free-text answer panel.
- `question approve "Choose a release" stable beta` opens an option-button panel.
- `question choose "Choose a release" --default stable stable --description "Stable release" beta` opens a single-select panel with stable selected.
- `question pick "Choose chapters" --max 2 --default intro intro --description "Introduction" conclusion --description "Conclusion"` opens a multi-select checkbox panel with intro checked and a cap of two.
- `question batch --id release choose "Release?" stable beta --id notes ask "Notes?"` opens a two-step panel and returns one JSON object keyed by the two ids.
- `question batch --id release choose "Release?" stable beta --id notes ask "Notes?" --default "Draft notes"` opens a two-step panel, and the `--default` text prefills the `notes` step's text field, which is submitted unless you change it.

An agent uses these commands from a final fenced block whose info string is `janissary`: exactly one `question` command in the block opens the panel, while a bare final line is prose that ends the turn and zero or more than one command in the block draws the shared correction.

**MCP tool**

A harness calls `question` through the [local MCP server](/user-documentation/advanced-agents/mcp-server) instead of typing the command. Supply `tab` as your own harness tab label from the `JANISSARY_TAB` environment variable, so the question opens on your tab on the first call. Codex can read the label with `printenv JANISSARY_TAB` when the project uses the Codex configuration installed by `janus init`.

`tools/list` advertises `kind` as `ask`, `approve`, `choose`, or `pick`, describes every field, and includes one worked call per kind:

```json
{"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}
{"tab":"opencode","kind":"approve","question":"Which implementation approach should we use?","options":["Incremental rollout","Full rewrite","Extend existing code","Spike first"]}
{"tab":"opencode","kind":"choose","question":"Which approach should we take?","options":[{"label":"Incremental rollout","description":"Ship in small steps"},{"label":"Full rewrite","description":"Replace in one pass"}],"defaultOption":"Incremental rollout"}
{"tab":"opencode","kind":"pick","question":"Which sections should the plan cover?","options":[{"label":"Intro"},{"label":"Conclusion"},{"label":"Tests"}],"defaultOptions":["Intro"],"max":2}
```

For `ask`, `options` is an optional list of strings and the answer is typed text. For `approve`, `options` is a list of strings and the answer is the chosen label. For `choose`, `options` is a list of objects with a `label` and an optional `description`, and `defaultOption` names one label exactly; the answer is the chosen label or typed text. For `pick`, `options` uses the same objects, `defaultOptions` is a list of labels to preselect, and `max` is a whole number of at least 1 that caps how many labels can be checked; checked labels reach the agent as compact JSON array text such as `["Intro","Conclusion"]`, while a typed alternative reaches it as plain text. **Cancel** returns `Question cancelled.`

Send the question and any context needed to answer it. Omit directions for using the panel in both single questions and batch steps. The `choose` and `pick` panels already show **Type your own answer**.

Supply `questions` instead of `kind` and `question` to ask several questions in one call. A batch call omits `kind` and `question`; one that gives either, or a top-level `options`, `defaultOption`, `defaultOptions`, or `max`, is refused with `Invalid question batch.` `questions` is a list of flat items, each carrying `id`, `kind`, `question`, and the per-kind fields above: `options`, `defaultOption`, `defaultOptions`, and `max`. An id must be non-blank and unique in the batch. The panel steps through the items one at a time, and the text result is one compact JSON object keyed by the caller's ids, with a `pick` value as an array of checked labels or, when a typed alternative is the answer, as plain text, and every other kind as a string:

```json
{"tab":"opencode","questions":[{"id":"release","kind":"choose","question":"Release?","options":[{"label":"stable"},{"label":"beta"}],"defaultOption":"stable"},{"id":"notes","kind":"ask","question":"Notes?"}]}
```

An `ask` item's `defaultOption` is the text prefilled in its step. A batch answers as one object such as `{"release":"stable","notes":"ship it"}`, and a batch of one question uses the same id-keyed object form.

A call outside the advertised shapes is refused by the MCP layer with its own input-validation error. A call that fits the shapes but fails validation opens no panel and returns one of these exact texts:

- `No tab named "<tab>".`
- `kind must be "ask", "approve", "choose", or "pick".`
- `question must not be empty.`
- `approve needs at least one option.`
- `options must be a list of strings.`
- `Invalid choice question.`
- `Invalid pick question.`
- `Invalid question batch.`
