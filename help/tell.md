### tell

Send a task to the tab's core ACP session, which runs the models and native command grants in the `tell` role. The shell prints the exact `tell <prompt>` line and returns to the bar immediately. If nothing else was printed, the settled answer appears as rendered Markdown beneath that line, one blank line below its `Thinking` marker. Otherwise, the shell prints your line again at the current bottom with the answer under it. Live activity appears in the session's connection tab.

**Usage**

`tell <prompt>`

`tell reset`

**Use cases**

- Ask the current tab's ACP agent to carry out a task while keeping the shell available.
- Use database create/delete or browser eval when those commands are granted to the tell role.
- Reset tell's conversation without ending the ask session.
- Cancel a running prompt from its connection tab without closing the session.

**Examples**

- `tell create a database called demo` asks the agent to create the database using its granted tools.
- `tell reset` closes only the tell session; its next prompt starts a fresh conversation.
- `connections close acp:tell:claude-haiku-4-5` closes the tell session using that live name.

**Notes**

- The models and commands come from the `tell` role in the project's `.janissary/roles.json`, else `~/.janissary/roles.json`. If the file has no tell role, the built-in tell defaults apply. A missing or empty `commands` list grants no tools; editing the role applies to its next prompt. The native vocabulary has thirty-six commands, and the built-in `tell` role grants thirty-four of them. It leaves out just two: `tab`, granted only by the default `user-interface` role, and `memory export`, which a role can grant by editing its command list but which no default role grants. The thirty-four it grants are database create, delete, query, and list; browser goto, content, and eval; question ask, approve, choose, pick, and batch; file read, glob, grep, write, edit, patch, list, stat, exists, head, and tail; web search and web fetch; `roles list`; `subagent`, which launches another agent using a named role's model choices and native commands; `notify`, which pushes a message into the notifications feed; and the six memory commands `memory record`, `memory search`, `memory get`, `memory update`, `memory remove`, and `memory list` (`memory open` is for people and is not a native command). An existing roles file is not migrated, so a saved tell role keeps the grants it lists and needs an explicit `subagent`, `notify`, or memory grant to use any of them.
- An effort level on a `claude` entry in the roles file is saved but ignored by Claude's ACP adapter, so it changes nothing for `tell` (or `ask`). A `codex` entry does use its level as a reasoning-effort setting.
- The agent has no built-in tools: no shell, file, or web tools of its own. It can only run the granted native commands. Its web search is the granted `web search` command, which needs a provider token; it reads a page with the granted `web fetch` command, which needs no token because it falls back to a direct fetch.
- The tell primer asks the model to gather all the input it needs and run all its tasks with the available commands before giving a final summary, and to make that summary a summary of the work it did. An ungranted command from an available tool owner returns `Command not allowed for role "tell": <subcommand>.` to the model as a tool result. For example, this is the expected result for `db sqlite create` when that command is removed from tell.
- The tell session is separate from ask. One ask and one tell prompt can run at once in the same tab. A second prompt for tell while its prompt is active is refused with `ACP: a prompt is already running.`; it is not queued. Ask can still run while tell is active.
- A leading word matching `tell`, in any case, is stripped from your prompt before it is sent; a leading word that only begins with it is kept. If nothing is left, the reply is `Usage: tell <prompt>.`
- An accepted tell line shows `Thinking` and a spinner at the start of the next line; click either to open its connection tab, then click `see thought process` after the answer settles to reopen the answering conversation. The link still works after a reset, model switch, or session close, but does nothing if you delete the conversation or it expires. A refusal, `tell reset`, or a final failed model attempt that never created a record leaves no link.
- Hover the marker or its settled link to see where it leads; that wording is also its accessible name, `Open acp:tell:<tab name>`. It follows the answering record's name after a fallback, and before the role has a record it uses the shell's current title or label. The marker is a decoration, not terminal text, so search and copy omit it, and it is pointer-operated; use `connections` for keyboard access. A prompt delivered with its own echo line is written once with the same marker, and later updates to it never write that echo again.
- If tell has no enabled model, the request reports `ACP: the tell role lists no models.`. If more than one model is tried and all fail, it reports `ACP: every model in the tell role failed.` with one line per attempt. Before fallback, the shell shows `ACP: <harness> <model> failed — trying <harness> <model>.`.
- `tell reset` reports `ACP tell session reset — next tell prompt will start fresh.` or `No active ACP tell session to reset.`. A prompt interrupted by reset or close reports `ACP session closed.`. Cancelling a prompt reports `ACP: prompt cancelled.` and leaves the session open. If the cancellation can't be written, for example because a remote connection is unavailable, the reply is `ACP: cancellation failed: <reason>` and the session closes instead.
- The connection tab's **Close session** action closes the tell record's own role. `connections close acp:tell:<provider/model>` closes that live tell session; its notification says `Closed connection acp:tell:<provider/model>.`. Closing the shell also closes both sessions.
- `tell` is available on supported local and remote shell tabs. Harness tabs do not offer tell commands.
