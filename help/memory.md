### memory

Read and write the memory store that agents in a harness session share, and find and open the local stores. Every form acts on this project's local `.janissary/memory/` and never reaches a remote host's store. An agent with a store id follows a trusted task's explicit memory lookup order when it defines one, and otherwise searches the selected store before exploring the repository. The `ask` and `tell` agents run the memory commands as their role grants them, and `memory open` is for people only; see `help roles`. See [Agent memory](/user-documentation/advanced-agents/agent-memory) for the full behavior.

**Usage**

`memory record <memory-id> [--title <title>] [--ref <ref>]... [--] "<content>"`

`memory search <memory-id> [--limit <n>] [--] "<query>"`

`memory export <memory-id> [[--] "<query>"]`

`memory get <memory-id> <n>`

`memory update <memory-id> <n> [--title <title>] [--content <text>] [--ref <ref>]... [--no-refs]`

`memory remove <memory-id> <n>`

`memory list`

`memory open <memory-id>`

**Use cases**

- Record a note in a store with `memory record`, and read it back with `memory get`. Each answers compact JSON, the same text an agent gets from the `memory` tool.
- Search a store's notes with `memory search`. The options may come before or after the query, and a bare `--` makes the word after it the query even when it starts with two hyphens.
- Read complete records with `memory export`. With no query it prints every record in ID order; with a query it prints the full matching records in search rank order. A bare `--` makes a query that starts with two hyphens text. Both forms print the same compact JSON the `memory` tool returns.
- Change or delete a note with `memory update` and `memory remove`.
- Find the id of a run's store with `memory list`. It prints one line per local store, newest first, as `<created date and time>  <uuid>` in local time. Stores with the same creation time are ordered by store id, descending. It prints `No memory stores.` when there are none. Files that are not readable stores are left out, and listing leaves no `-wal` or `-shm` file behind. An `ask` or `tell` agent may run it only where its role grants it.
- Read a store's records in the SQL browser with `memory open <memory-id>`. A new tab opens, titled with the store id. A file that exists but is not a readable store is left to the SQL browser to report. This form is for you and is not offered to agents.

**Search queries**

`memory search` and a queried `memory export` take words, quoted phrases, and the operators `AND`, `OR`, and `NOT` in capitals only. Words written next to each other must all match. `NOT` binds tightest, then `AND`, then `OR`, and parentheses group part of a query, as in `(a OR b) AND c`. A word ending in `*` is a prefix, so `foo*` finds `foo` and `foobar`. A minus directly before a word, a quoted phrase, or a group reads as `NOT`, so `alpha -beta` excludes `beta`. A run of minuses before a quoted phrase or a group reads as one `NOT`, so `alpha --"beta"` excludes the phrase. Text right after a quoted phrase's closing `*` is a separate word. A word or phrase with no letter or digit is dropped before the search runs. The store directory and files are readable by their owner only, and an existing readable entry is tightened on open unless it is a symlink, another kind of entry, or owned by someone else.

A search returns at most 10 hits by default, or at most the `--limit` you give, from 1 to 50. Each hit has `id`, `title`, `refs`, `updated`, and `snippet`, and never the full content. Title matches count most, then references, then content, then identifiers, which are split for the index.

**Retention**

A store stays on disk across launches and is not cleared by a launch. At launch Janissary removes a store only when the newest of its `.sqlite`, `-wal`, and `-shm` files was last modified more than `logRetentionInDays` days before launch (default `7`). It removes the `-wal` file first, then the `-shm` file, then the database file, and a failed removal ends that store's sweep so a later launch retries what remains. A `logRetentionInDays` of `0` removes every store last modified before launch. See [Agent memory](/user-documentation/advanced-agents/agent-memory#retention) for the full behavior and [App configuration](/user-documentation/getting-started/configuration) for the setting.

**Refusals**

The checks run before any store is opened, and the first failing check decides the refusal. The same texts come back from the `memory` tool.

- `Invalid memory store id "<id>".` for a store id that is not a lowercase UUID.
- `action must be "record", "search", "get", "update", "remove", or "export".` for any other action. Over MCP, `list` is not an action and is refused this way, because `memory list` is a command only.
- `content must not be empty.` for a `record` with blank content, or an `update` that gives blank content.
- `update needs title, content, or refs.` for an `update` that gives none of them.
- `limit must be a whole number from 1 to 50.` for a `search` limit outside that range.
- `id must be a whole number.` for a `get`, `update`, or `remove` whose record number is missing or is not a whole number of zero or more.
- `No memory <n> in store <store id>.` for a record number the store lacks.
- `Invalid memory search: <problem>. Example: "exact phrase" OR prefix* AND NOT term` for a query that cannot be searched. The problem is one of `empty query`, `unbalanced quote`, `unbalanced parentheses`, `dangling operator`, `nested too deeply`, or `query too long`. A refused search or export creates no store file.

**Examples**

- `memory export 0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47 "build-memory"` prints only the matching record, with its full `"content"` and no search snippet.
- `memory list` prints `2026-12-01 09:14:52  0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47` for a store made that morning.
- `memory open 0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47` opens the store in a SQL browser tab and prints nothing in the current tab.
- `memory open ABC` is refused with `Invalid memory store id "ABC".` and opens no tab.
- `memory open 00000000-0000-0000-0000-000000000000` is refused with `No memory store "00000000-0000-0000-0000-000000000000".` when no such file exists.
- `memory list now` and a bare `memory` print the usage text.
- `memory open` with the `sql` command disabled is refused with that command's own message.
- `memory search 0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47 "question validation"` returns ranked hits with snippets and no full content.
- `memory get 0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47 9` is refused with `No memory 9 in store 0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47.` when the store has no record 9.
- `memory search 0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47 ""` is refused with `Invalid memory search: empty query. Example: "exact phrase" OR prefix* AND NOT term` and creates no store file.
