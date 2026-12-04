### memory

Read and write the memory store that agents in a harness session share, and find and open the local stores. Every form acts on this project's local `.janissary/memory/` and never reaches a remote host's store. The `ask` and `tell` agents run the memory commands as their role grants them, and `memory open` is for people only; see `help roles`. The full behavior is in `product/specs/agent-memory.md`.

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
- Find the id of a run's store with `memory list`. It prints one line per local store, newest first, as `<created date and time>  <uuid>` in local time. It prints `No memory stores.` when there are none. Files that are not readable stores are left out. An `ask` or `tell` agent may run it only where its role grants it.
- Read a store's records in the SQL browser with `memory open <memory-id>`. A new tab opens, titled with the store id. This form is for you and is not offered to agents.

**Examples**

- `memory export 0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47 "build-memory"` prints only the matching record, with its full `"content"` and no search snippet.
- `memory list` prints `2026-12-01 09:14:52  0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47` for a store made that morning.
- `memory open 0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47` opens the store in a SQL browser tab and prints nothing in the current tab.
- `memory open ABC` is refused with `Invalid memory store id "ABC".` and opens no tab.
- `memory open 00000000-0000-0000-0000-000000000000` is refused with `No memory store "00000000-0000-0000-0000-000000000000".` when no such file exists.
- `memory list now` and a bare `memory` print the usage text.
- `memory open` with the `sql` command disabled is refused with that command's own message.
