# Asking the user questions

When you need to put a question to the user, ask it through the `question` tool on the `janissary` MCP server. Janissary shows it in a question panel on your own tab, notifies the user when that tab isn't focused, and returns the answer as the tool's result. Pass your own tab label from the `JANISSARY_TAB` environment variable as `tab`. Pick the kind that fits the question:

- `ask` for a free-text answer
- `approve` for one choice among short option labels
- `choose` for one choice among options that carry descriptions, optionally with a default
- `pick` for any number of choices among options, optionally capped and with defaults

Fall back to your harness's standard way of asking only when one of these holds:

- The Janissary MCP server is not connected: no `janissary` server is in your tool list, or a call fails because the server can't be reached.
- The `question` tool is not available on that server.
- The question can't be asked through the tool because it lacks the functionality the question needs.

A `Question cancelled.` result is the user's answer, not a reason to fall back. This section changes how you ask, not whether you may: a task that tells you to run unattended and not ask questions still forbids asking.
