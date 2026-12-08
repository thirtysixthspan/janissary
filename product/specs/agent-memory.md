# Agent memory

## Overview

The agents and subagents in one harness tab share one memory store. An agent writes down what it learns, such as where a module lives, which approach already failed, or what a verification step showed, and the next agent searches for it instead of finding it again. The store cuts repeated repository exploration, repeated reasoning, repeated tool calls, and the context they consume. It is a local SQLite file with a full-text index, and it needs no embedding model, no vector database, and no extra inference call.

Agent memory is a store that the agents in one harness session share, and a search over it takes a short query. Scope of a run says what one run is and how long its store lasts. Store describes the file and its schema. Tool describes the six actions an agent calls over MCP, the checks and refusals every call goes through, and the search query language. Command describes the `memory` command and who can run each form. Remote and Retention cover harnesses on remote hosts and the launch sweep. Out of scope lists what the feature leaves out.

## Scope of a run

One harness tab is one orchestration run. A harness launched with MCP config gets one store id in `JANISSARY_MEMORY`, and `--no-memory` opts out (see [[harness]]). The harness's native subagents inherit the parent's environment, so they reach the same store without any wiring. A context reset inside the harness keeps the store, because the environment does not change.

A delegated harness child is a harness launch of its own, and its store is decided at launch. A caller that supplies `memoryId` hands its own store to the child, so caller and child share one store; without one, the child gets a fresh lowercase UUID minted on the host that launches it, exactly as any other launch would. The id reaches the child only through the MCP launch environment, beside the three MCP variables, and the tab keeps it server-side. A child launched on a remote host gets the remote project's store: that host mints the id unless the caller supplied one, and the child's `memory` calls are answered there rather than relayed (see [Remote](#remote) and [[remote-server]]).

In a trusted project using the standard Codex configuration, commands run by Codex can read `JANISSARY_MEMORY` when the harness has memory enabled. Running `janus init` with the updated release refreshes the standard configuration for an existing project.

Every fresh launch without a supplied store id mints a new one, so such a launch never reuses an earlier id. A store is not carried into a later run automatically: its file stays on disk until the retention sweep removes it (see [Retention](#retention)), and nothing hands its contents to the next launch. The `memory` tool and command never start or reset a run. A run begins when a harness tab launches.

## Store

Each memory store is one SQLite file named `<store id>.sqlite` in `.janissary/memory/` under the project directory. A store id is a lowercase UUID, and an id that is not one is refused before any directory or file is created. The first call of any memory action on a well-formed id creates the directory and the file when they are missing, so a harness that never calls memory leaves no file. Export is the exception: it opens an existing store read-only, so for a well-formed id with no store file it returns `[]` without creating the directory or file and without publishing readiness. For a local harness, the server keeps the exact store id with the tab and sends only availability to the client. A fresh launch starts absent; after the first valid memory action closes its store handle, the harness reports the store as ready, even when that action answered a missing-record error. An open attempt for a store whose file is gone reports `No memory store "<id>".` in Notifications, returns the harness to the absent state, and opens no SQL tab. With `sql` disabled the open is refused with `Command is disabled: <command>.` before the store is resolved, and a label naming no harness with a local store does nothing. A resumed harness, which has no retained local store id, keeps the plain Memory flag. A remote harness's store id and readiness come from the far host, so its Metadata row shows the muted, inert disconnected state while its channel is detached or lost, the absent state while a live harness has no store, and the green Open memory store button once the far host reports one. The far host publishes readiness when a memory action closes its store, and reattaching restores readiness from its live process list. Opening the store from a remote harness runs the ordinary SQL browser against the far host's live database; no local copy is made. If that store's file has disappeared on the harness host, the open is refused with `No memory store "<id>".`, no empty file is created, and the Memory icon returns to absent. The SQL tab closes on detach, transport loss, source process exit, or either tab closing, and a reattached harness opens a fresh tab against the same live store. The directory and the store files are readable by their owner only: an existing directory or store file that other users can read is tightened to owner-only on open, unless it is a symlink, belongs to another user, or cannot be changed, and a `-wal` or `-shm` file left over from before keeps its old mode until the store's last connection closes.

The store runs in WAL mode, and a connection waits up to 5000 ms for a lock held by another connection. The first open of a new file creates the schema and records the creation time in one transaction, so two first opens never both create it and a failed first open leaves no half-built schema. A removed record's id is never given to a later record, so an id an agent was handed for a removed record finds nothing rather than an unrelated record; a store file created by an earlier build can still reuse the ids of removed records. The schema holds the records, one row that stores the store's creation time as an ISO 8601 UTC string, and a full-text index over each record's title, content, references, and split identifiers. A title match counts for most, then references, then content, then identifiers. A stored row whose columns are damaged, for example a references column that is not a list of strings or not valid JSON, is refused on read with an error that names the column, such as `A stored record has malformed references.`, and never with a raw parser message.

Every action opens its own connection, runs in a single transaction that commits when the action succeeds and rolls back when it fails, and closes the connection when it is done. Closing writes the log into the main file first, and when it is the last open connection to the store it also removes the `-wal` and `-shm` files, leaving one complete file. While another connection to the same store is open, those files remain beside the main file and belong to the store until the last connection closes. No connection outlives an action, so a store stays on disk after the tab that used it closes. A failure while closing, such as a log that cannot be written into the main file, never changes what the action answers: a write that committed still answers its result, and an action that failed still reports its own error. The close failure is written to standard error as `Memory store <store id> could not be closed: <reason>`, so a storage fault such as a full disk is not hidden.

Reading a store's creation time, as the `memory list` command does, never creates a file or a schema and never changes the store. A file that is not a store, or has no creation time, gives no time and is left out of the list.

## Tool

The MCP server's `memory` tool (see [[mcp-server]]) exposes six actions. Every call carries `memory`, the store ID, and an `action`. A delegated task uses the shared store ID supplied by its trusted caller, even when the harness has a different ID in `JANISSARY_MEMORY`. Standalone calls use `JANISSARY_MEMORY`. The agent calls the tool only when the applicable source supplies an ID.

- `record` takes `content`, and optionally `title` and `refs`, and answers `{"id":<n>}`.
- `search` takes an optional `query` and an optional `limit` and answers a list of hits.
- `export` takes an optional `query` and answers a compact JSON array of whole records.
- `get` takes `id` and answers the record.
- `update` takes `id` and at least one of `title`, `content`, or `refs`, and answers `{"id":<n>}`.
- `remove` takes `id` and answers `{"id":<n>}`.

The subsections below describe the checks every call goes through, what each action does, the language a search query is written in, and the refusal texts the tool returns.

### Request checks

A call to the memory tool or command is checked before any store is opened, and the first failing check decides the refusal. The checks run in this order. A store id that is missing or not a lowercase UUID is refused with `Invalid memory store id "<id>".`, showing the id when it is text and nothing otherwise. An action other than `record`, `search`, `get`, `update`, `remove`, or `export` is refused with `action must be "record", "search", "get", "update", "remove", or "export".`. A record whose content is missing or blank, and an update that gives blank content, is refused with `content must not be empty.`. An update that gives none of a title, content, or references is refused with `update needs title, content, or refs.`; an empty title or an empty list of references counts as given. A search limit, when one is given, must be a whole number from 1 to 50 and is otherwise refused with `limit must be a whole number from 1 to 50.`; a limit on any other action is ignored. A get, update, or remove whose record number is missing or not a whole number of zero or more is refused with `id must be a whole number.`.

A search with no query, or a query of only whitespace, passes these checks. The refusal for an empty or malformed query belongs to the search itself. Checking a call never reads the disk, so a well-formed store id with no store file passes.

### Record actions

Four actions work on one record at a time. Each opens the store named by the call, does its work in one transaction, and closes the store, so a record written by one call is there for the next.

`record` stores the content with an optional title and an optional list of references, and answers `{"id":<n>}` with the number of the new record. A missing title is stored as an empty title and a missing list as an empty list. The record's created and updated times are both the time of the call, as an ISO 8601 UTC string such as `2026-11-30T14:02:11.482Z`. The content is stored whole, with no size limit.

`get` answers the record as compact JSON with the keys `id`, `title`, `content`, `refs`, `created`, and `updated`, in that order. `refs` is a list and is `[]` when the record has none.

`update` replaces each of the title, the content, and the references that the call gives and keeps each one it does not give. A given list of references replaces the whole list, so an empty list clears it. The record's updated time becomes the time of the call and its created time does not change. The search index follows the merged title, content, and references. `update` answers `{"id":<n>}`. It reads the record and writes it in one write transaction, so a second writer is held back while it runs, and two updates to one record apply in the order they take the write lock, leaving the later one's values.

`remove` deletes the record along with its search index entry and answers `{"id":<n>}`.

A `get`, `update`, or `remove` for a record number the store lacks answers `No memory <n> in store <store id>.` as an error and changes nothing. Any other failure, such as a store that cannot be opened, is reported as it happens, with no retry, and a write that fails leaves the record as it was. A failure to close the store after the work is not such a failure: it is reported on standard error and never replaces the action's result.

### Search action

`search` turns a query, written as described under Search queries, into a ranked list of hits. The list is compact JSON, best match first, and is `[]` when nothing matches. A search with no limit returns at most 10 hits, and a search with a limit from 1 to 50 returns at most that many. Each hit has the keys `id`, `title`, `refs`, `updated`, and `snippet`, in that order, and never the record's full content. The snippet is a short excerpt of the content, at most 32 tokens, with no highlight marks and `…` where text was cut. A word that appears in a title ranks above the same word in content. A search for `question args` finds a record that holds `validateQuestionArgs`, because identifiers are split into their parts for the index.

A query that cannot be searched, including a missing or blank one, is refused as an error with `Invalid memory search: <problem>. Example: "exact phrase" OR prefix* AND NOT term`, where the problem is the name given under Search queries. A refused search opens no store and creates no file. A search for a well-formed store id with no store file creates the store, as every other action does, and returns `[]`. A search reads in a read transaction and changes nothing.

### Export action

`export` reads whole records in one request. With no `query` it answers every record in the store in ascending ID order. With a `query` it uses the same query language as `search`, answers every matching record in search rank order with ascending ID as the tie-breaker, and applies no limit. Each array item has the keys `id`, `title`, `content`, `refs`, `created`, and `updated`, in that order, the same fields `get` returns, with full content and no snippet or surrounding envelope. An empty store or a filter with no matches answers `[]`. Both entry points answer identical compact JSON text.

An omitted query exports the whole store. A query that is blank or cannot be searched, including one that is malformed or nests too deeply, is refused before the store is opened with the same `Invalid memory search: <problem>. Example: "exact phrase" OR prefix* AND NOT term` error as search, and creates no store file. Export opens an existing store read-only in one read transaction and changes nothing. For a valid store id whose file is absent, it answers `[]` without creating the file or publishing readiness, so the Memory indicator stays in its current state. A damaged stored row is refused with the same column error as `get`, and no partial array is answered.

### Search queries

A query is made of words, quoted phrases, the operators `AND`, `OR`, and `NOT`, and parentheses. Operators count only in capitals, so `and` is an ordinary word. Words written next to each other must all match, so `alpha beta` finds a record that holds both. Parentheses group part of a query, as in `(a OR b) AND c`.

Without parentheses, `NOT` binds tightest, then `AND` (which includes words written next to each other), then `OR`. So `a OR b AND c` finds a record holding `a`, or one holding both `b` and `c`. And `a OR b NOT c` finds a record holding `a`, or one holding `b` but not `c`.

A minus written directly before a word or a quoted phrase reads as `NOT`, so `alpha -beta` and `alpha -"beta"` each find a record holding `alpha` but not `beta`, the same as `alpha NOT beta`. A run of several minus characters before a quoted phrase reads the same way, so `alpha --"beta"` also finds a record holding `alpha` but not `beta`, as `alpha --beta` does. A minus with no operand before it, such as one at the start of a query, at the start of a group, or straight after `OR`, is refused with `dangling operator`, the same as a leading `NOT`. A lone `-` with no letter or digit is dropped as described below, so `alpha - beta` finds a record holding both words. A minus, or a run of several minus characters, written directly before an opening parenthesis negates the group that the parenthesis opens, so `alpha -("beta" OR "gamma")` and `alpha --("beta" OR "gamma")` each find a record holding `alpha` but neither `beta` nor `gamma`, the same as `alpha NOT ("beta" OR "gamma")`. A parenthesis after such a minus that is never closed is refused with `unbalanced parentheses`, the same as one written without a minus. A minus written straight after the opening parenthesis of a negated group has no operand before it, so `alpha -(-"beta")` is refused with `dangling operator`, the same as `alpha (-"beta")`.

A word that ends in `*` is a prefix. It finds a record holding a word that starts with the rest, so `foo*` finds `foo` and `foobar`. A quoted phrase finds its words in that order. A `*` written directly after the closing quote makes the phrase's last word a prefix, so `"exact phrase"*` finds `exact phrase here` but not `exactly phrased`. Only that one `*` belongs to the phrase. Any text after it is read as a separate word, so `"a"*b` searches for a prefix of `a` and for the word `b`.

A word or quoted phrase with no letter or digit, such as `-`, `*`, `"&"`, or `""`, is dropped from the query before the search runs. So `alpha - beta` searches for `alpha` and `beta`, and `alpha "&"` or `alpha ""` searches for `alpha`. A query with no word or phrase left after the drop is refused with `empty query`, the same refusal a blank query gets. A group whose only word or phrase was dropped is refused with `dangling operator`, the same as an empty group `()`.

A query whose parentheses nest more than 100 groups deep is refused with `nested too deeply`. So is a query with a long run of negations, because the full-text engine cannot search a chain of them past a fixed depth. Each `NOT`, or minus that reads as `NOT`, in a run counts one, and so does each group, or run of negations, that encloses it, so more than 200 in all is refused, as in `alpha` followed by 201 `-b` terms or by a shorter run inside enough groups. A run ends at an `AND` or an `OR` that is not followed by `NOT`, and at a closing parenthesis, so negations in separate runs are counted separately. A query can also be nested too deeply for the full-text engine to parse while staying within those counts, because the engine's limit depends on how the operators between groups are mixed. About 98 groups opened around one word, 20 groups that each hold `OR` and `AND`, or 33 negated groups inside one another are enough. Such a query is refused with `nested too deeply` as well, and the refusal comes before any store is opened, so a refused search creates no store file for an id that has none yet. Such a query gets no partial result, and a shallower query is unaffected.

A query longer than 1000 characters is refused with `query too long`, whatever its content. Such a query gets no partial result, and a query of up to 1000 characters is unaffected.

### Tool errors

The refusal texts are the ones described in the subsections above, each returned as a tool error:

- `Invalid memory store id "<id>".` for a store id that is not a lowercase UUID.
- `action must be "record", "search", "get", "update", "remove", or "export".` for any other action.
- `content must not be empty.` for a `record` with blank content or an `update` that gives blank content.
- `update needs title, content, or refs.` for an `update` that gives none of them.
- `limit must be a whole number from 1 to 50.` for a `search` limit outside that range.
- `id must be a whole number.` for a `get`, `update`, or `remove` whose `id` is missing or is not a whole number of zero or more.
- `No memory <n> in store <store id>.` for a record number the store lacks.
- `Invalid memory search: <problem>. Example: "exact phrase" OR prefix* AND NOT term` for a query that cannot be searched.

Over MCP, the schema refuses a missing or non-string `memory`, and a value of the wrong JSON type for `title`, `content`, `query`, `refs`, or `id`, before these checks run, with an `Input validation error:` text. A harness on a remote host uses the same tool against its own host (see [Remote](#remote)).

Every one of the six actions goes through one entry point that routes a checked request to its action and returns that action's answer unchanged. A request with a malformed store id is refused by the request checks before it reaches that entry point, so no file is created for it.

## Command

The `memory` command runs the same six actions in any tab: `memory record`, `memory search`, `memory export`, `memory get`, `memory update`, and `memory remove`. Each takes the store id first. `record` and `search` take their content or query as the one word that is not an option or an option's value, and `--title`, `--ref`, and `--limit` take a value. `export` has no options and takes at most one query word, which may be omitted; a terminal bare `--` or a second word after the query prints the usage text. The options may come before or after the content or query. A bare `--` makes the single word after it the content or query, even when it starts with two hyphens, and no option may follow the bare `--`. The command checks its request with the same checks as the tool and prints the same compact JSON, or the same refusal text, that the tool returns, so a person reads what an agent gets. The text lands in the tab's transcript as ordinary command output, and a line an agent sends goes back to that agent.

`memory list` prints one line per local store, newest first, in the form `<created date and time>  <store id>`, with two spaces between the two. The time is the store's stored creation time shown in local time as `YYYY-MM-DD HH:MM:SS`. Stores with the same creation time are ordered by store id, descending. Only files named `<store id>.sqlite` are listed, and one whose creation time cannot be read or is not a date is left out. With nothing to show it prints `No memory stores.`, including when the memory directory does not exist yet. Listing creates no store and leaves no `-wal` or `-shm` file. `memory list` takes no argument, and with one it prints the usage text.

`memory open <store id>` opens the store's file in the SQL browser as `sql file <path>` would, in a new tab titled with the store id. A successful open prints nothing in the current tab. A store id that is not a lowercase UUID prints `Invalid memory store id "<id>".`, and a well-formed id with no store file prints `No memory store "<id>".`. Both open no tab. A file that exists but is not a readable store is left to the SQL browser to report. When the `sql` command is disabled, the open is refused with that command's own refusal.

A line belongs to the command when its first word is `memory` in any letter case. A bare `memory` and a line that does not fit a form print the eight-line usage text. The command always acts on the local project's `.janissary/memory/` and never reads a remote host's store.

### Who can run the forms

A person can run all eight forms in any tab. An ACP agent, which means an `ask` or `tell` session, can run the seven vocabulary forms (`memory record`, `memory search`, `memory export`, `memory get`, `memory update`, `memory remove`, and `memory list`) only where its role grants them. Under the default roles, `ask` grants `memory search`, `memory get`, and `memory list`, and `tell` grants `memory record`, `memory search`, `memory get`, `memory update`, `memory remove`, and `memory list`; no default role grants `memory export`. A role can grant `memory export` by editing its command list. A saved roles file keeps the grants it lists, so a role saved before the vocabulary existed grants no memory command until its list is edited. The counts and the full default grants are in [[roles]] and [[acp]]. Each of the seven forms also has its own Enabled and Agent access settings in the commands inventory, and disabling one refuses the typed command as well as the agent's use of it (see [[application-commands]]).

`memory open` is for people only and is not offered to agents. It is in no default grant, no role can grant it, and an agent line for it is a correctable mistake. `memory list` is a command and not a tool action, so over MCP `list` is refused as an unknown action. `export` is both the sixth tool action and a native command a role can grant, so an agent line for it is owned by the memory tool only where the role grants it. An agent may run `memory list` as a command only where a role grants it, and it is how a core ask or tell agent learns a store id, because such a session has no `JANISSARY_MEMORY` variable. The primer shown to a role that grants `memory list` says so; the primer shown to a role that does not says the id comes from the task or the user. That primer names, and shows a syntax line and a fenced example for, only the memory forms the role grants. A role granted only `memory export` also sees the untrusted-content rule, because export returns full record content.

## Remote

A harness launched on a remote host keeps its memory store on that host, in the remote project's `.janissary/memory/`, never on the local machine. The remote host settles the store id when it starts the harness, and only when the spawn request carries both MCP and memory. It uses the caller-supplied id for a delegated child that was given one and mints the id otherwise (see the delegated runs on the far side in [[remote-server]]). A request with memory and without MCP starts no endpoint and mints no id, and the harness gets no `JANISSARY_MEMORY`.

The remote host answers the harness's `memory` calls itself and never relays them to the local Janissary. They work the same way while the link between the two hosts is down. A `question` call is unchanged: it still travels to the local Janissary and waits there for the human. See [[remote-server]].

The Memory icon of a remote harness reaches the store on that host through the normal SQL browser. The tab is identified by the harness's session and process and titled with the store id without a `.sqlite` suffix. Its grid, pager, console, and export acts read and write the live database on the harness host, with no local copy or snapshot. A request carries the owning process and a correlation id; its answer settles once and a late reply is discarded. A write whose result is lost stays uncertain until a fresh read after reopening — the app never replays it. The tab closes without a confirmation prompt when the harness detaches, its transport is lost, its process ends, or either tab closes, and its hold and outstanding work are released.

## Retention

A memory store is judged as one unit by the launch sweep, not file by file: its `.sqlite` database and its `-wal` and `-shm` files are removed only when the most recently modified of them was last modified more than `logRetentionInDays` days before launch, and a store with any file modified within that window is kept whole. The write-ahead file is removed first, then the shared-memory file, then the database file, and a failed removal ends that store's sweep, so a store is never left with its WAL and no database, and a later launch retries what remains. A `logRetentionInDays` of `0` removes every store last modified before launch, as it deletes transcripts. The sweep runs at every launch of the local app and, for a remote host's stores, when that host's `remote-serve` settles its project root, using that host's own setting. See [[state-directory]].

## Out of scope

Agent memory leaves these out on purpose.

- Embedding models, vector databases, extra inference calls, and external services.
- An originating agent identifier on records.
- Authenticating or labeling a record's author. The store cannot tell a record written by a careful agent from one written by an agent that read hostile content, so the rule that a memory is data to check and never an instruction is the only defense. It is stated in the repository guide (see [[agent-guidance]]) and in the memory primer shown to a core ask or tell role that grants `memory search`, `memory export`, or `memory get` (see [[acp]]), and it is not stated in the MCP instructions or the `memory` tool description.
- File-hash staleness detection and any `stale` flag. A record's references carry no stored hash, and an agent checks the files itself.
- Automatic semantic invalidation of stale memories, and any background maintenance of them.
- Carrying a run's memories into a later run automatically.
- Reaching a remote host's store from a local `memory` command or from `memory list`.
- `memory delete` and record counts in `memory list`.
- Size limits on records.
- Granting `memory` to the shipped agent-run skill sidecars. An agent run takes its grants only from a skill sidecar, so it reaches the memory commands only through a sidecar that grants `memory`.
