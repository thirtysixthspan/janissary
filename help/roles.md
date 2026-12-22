### roles

Open the roles tab to edit each role's model choices and native commands for `ask`, `tell`, and other named roles such as `user-interface`.

**Usage**

`roles`

`roles list`

**Use cases**

- Browse the available agent roles.
- Review the harness, model, effort, and command choices assigned to each role.
- Print the roles and their enabled models and commands as JSON with `roles list`, for scripts or for an agent to read.
- Choose only enabled models from the catalog; use `models` to refresh or edit that catalog.
- Grant native commands to roles used by `ask` and `tell`. The default `ask` role can query databases, browse pages, read files from the workspace, find workspace files by path, find text inside workspace files, list folders with `file list`, describe a path with `file stat`, check whether a path exists with `file exists`, and read the first or last lines of a file with `file head` and `file tail`. It can also search the web, read a web page, ask or approve questions, choose a described option with an optional preselected default via `question choose`, check several described options with an optional cap via `question pick`, batch several questions into one panel via `question batch`, push a message into notifications, and read the shared memory store with `memory search`, `memory get`, and `memory list`. `tell` grants all of those plus database create/delete, browser eval, writing and editing workspace files, applying a multi-file patch, speaking text or a text file into an audio file with `tts text` and `tts file`, launching another agent with `subagent`, notifications with `notify`, and changing the memory store with `memory record`, `memory update`, and `memory remove`. The default `user-interface` role grants only `tab`, which lets an agent focus, move, arrange, and dock tabs.
- Edit `~/.janissary/roles.json`, or a project's `.janissary/roles.json`, which replaces it entirely. The `ask` and `tell` commands use their matching roles; other roles, including `user-interface`, remain saved choices that a person, script, or `subagent --role` can launch by name.
- In the roles tab, grants appear in the native command order with duplicates kept together. Unknown commands are dimmed with `Not a native command`, and disabled ones with `Disabled application-wide` or `Disabled for agents`; empty **Models** and **Commands** sections read `No models` and `No commands`.

**Examples**

- `roles` opens the roles tab, where each card has **Models** and **Commands** sections.
- `roles list` prints one JSON object with a top-level `roles` array. Each role shows its name, description, the model choices that are still in the enabled catalog, and its native command grants.
- `roles left` is refused with `Usage: roles`. `roles list left` is refused with `Usage: roles list`.
- `models` opens the model catalog used by role choices.
