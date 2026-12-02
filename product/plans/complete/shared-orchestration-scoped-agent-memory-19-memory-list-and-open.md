# Add memory list and memory open to the memory command, with its help

**Complexity: 6/10** — ~80 added lines, 2 edited files, 14 requirements, 20 test scenarios, 3 new units (p=6.07)

## Goal

This is subplan 19 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. The memory command from subplan 18 can run the five store actions. This subplan adds the two forms that are for people and not for agents. `memory list` shows which local stores exist, newest first, so a person can find the id of a run. `memory open` opens a store file in the SQL browser to read its records. It also adds the help page, the command's help rows, and the spec's Command section, now that every form exists.

## Requirements

1. `memory list` prints one line per local store it can read, in the form `<created datetime>  <uuid>`, with exactly two spaces between the two. The datetime is the store's stored creation time shown in local time as `YYYY-MM-DD HH:MM:SS`, with no milliseconds and no zone suffix. Source requirement 44 ("One line per store") and the source design decision on the list.
2. `memory list` with no store to print prints `No memory stores.` and nothing else. That covers a memory directory that does not exist yet and a directory whose every file is left out by Requirement 4. Source requirement 45.
3. `memory list` reads only the files that `listMemoryStoreFiles()` returns, which are named `<well-formed uuid>.sqlite`, and it reads each file's creation string with `readMemoryStoreCreated`. Source design decision "`memory list` lists only files named ...".
4. A file is left out of the list when its creation string cannot be read, which covers a damaged `meta` row, and also when the string does not parse as a date. The second case is a decision of this plan: without it, a damaged value would print as `NaN`.
5. Listing creates no schema and leaves no `-wal` or `-shm` file behind. Source design decision on the list, which reads the `meta` row through a read-write connection and closes it.
6. The order is by the stored ISO creation string, descending, so "newest first" depends on the stored time and not on the local clock or the time zone. Two stores whose stored strings are equal are ordered by uuid, descending, so the output is the same on every run. Source design decision on the list.
7. `memory list` with any argument prints the usage text, because subplan 17's parser refuses it (its Requirement 6). Source requirement 46 says `list` is not exposed over MCP, which Requirement 8 covers.
8. Over MCP, `memory` with action `list` is refused by the validator with the approved action text, so `list` is never a tool action. Source requirement 46. This subplan adds no MCP code. Subplan 5's validator enforces the rule.
9. `memory open <id>` checks the id shape first. A malformed id prints `Invalid memory store id "<id>".` in the current tab, opens no tab, and dispatches nothing. Source requirement 49.
10. `memory open <id>` with a well-formed id that has no file prints `No memory store "<id>".` in the current tab, opens no tab, and dispatches nothing. Source requirement 48.
11. `memory open <id>` for an existing store dispatches `sql file <absolute store path>` through the command manager with the current tab's label and index, so the SQL browser opens the file as a typed `sql file` would. The tab is titled with the uuid by the browser's own rule. Source requirement 47 and the source design decision on `memory open`.
12. A disabled `sql` command refuses the dispatch in the ordinary way, with the manager's own refusal text. This subplan adds no check of its own. Source design decision on `memory open` ("a disabled `sql` command refuses it the ordinary way").
13. `memory list` and `memory open` read and open local stores only, and neither reaches a remote host. Source requirement 57 and the decision "Always act on local stores".
14. `memory open` is for people only. It is not an ACP vocabulary name, and no default grant includes it. This subplan adds no vocabulary entry and no grant, so subplan 20 enforces the rule. Source requirement 50, its `memory open` half.
15. `help/memory.md` describes the command, each form, its output, and its refusals, and it names `product/specs/agent-memory.md`. This is documentation and is checked by reading. Source Implementation step 5 names the page.
16. `help/commands.md` gets eight `memory` rows, `memory`, `memory get`, `memory list`, `memory open`, `memory record`, `memory remove`, `memory search`, and `memory update`, placed between the `mcp` and `models` rows in that order. This is documentation and is checked by reading. Source Implementation step 5 names the rows.
17. `product/specs/agent-memory.md` gets a `## Command` section that lists the seven forms with their output and refusals. This is documentation and is checked by reading. Source Implementation step 6 names the spec.

## Design decisions

- `memory list` text lives in `src/memory/list.ts`, a new pure module that is created whatever the command file's size, so the sort, the left-out rule, and the line shape are testable without a store file or a command manager. Its function, `memoryStoreListText`, takes the list of files and the reader from subplan 3 as a parameter, and it returns the whole output: one line per listed store joined with newlines, or `No memory stores.` when no line survives. The module imports no store module and no `node:` module except `node:path` for the uuid's basename.
- The local-time shape comes from a new function, not from the existing helpers. `getDateStr` and `getTimeStr` take no argument, read the clock, and `getTimeStr` adds milliseconds (Assumptions 9 and 10), so neither can format a stored string. The new `formatLocalDateTime` goes in `src/datetime.ts`, beside them. It takes the stored ISO string, reads its local date and clock with the same two-digit padding the existing helpers use, and returns the `YYYY-MM-DD HH:MM:SS` text. It returns `undefined` when the string does not parse. It is one new unit with its own test. The existing helpers and their callers in `src/activity-log/logger.ts` do not change.
- The sort compares the stored strings with plain string comparison, not `localeCompare`, so the order is code-unit order. For the fixed-width ISO form that is chronological order. Ties go to the uuid, descending. The order uses only the stored strings, so it does not depend on the clock or the zone (Requirement 6).
- `memory open` checks in a new module, `src/memory/open.ts`, which exports `memoryOpenTarget(id)`. It returns `{ path }` for an existing store, or `{ error }` with the refusal text. The id check comes first, then the file check (Requirement 9 before Requirement 10).
- The malformed-id text is not typed a second time. Subplan 5's validator owns it (Assumption 11). `memoryOpenTarget` calls `validateMemoryArgs` with the id and a `get` request for record 1. That request is valid apart from the id, and subplan 5 checks the id first, so the only possible refusal is the store-id text, and the function returns it. The text `No memory store "<id>".` is new, and it lives in `open.ts`.
- The file check is `existsSync` on `memoryStorePath(id)`. A file that exists but is not a readable store is not refused here. The SQL browser reports its own error for a damaged file.
- The path goes into the `sql file` text verbatim, with no quoting. The SQL browser takes everything after the `file` keyword as the path, trimmed at its ends (Assumption 1), so a path with spaces survives. The command returns the promise from `executeCommand`, and a successful open prints nothing in the current tab. The new tab appears in the centre, as every `sql file` tab does.
- The list and open outputs go through `appendCommandOutput` with the invocation, as subplan 18's run path does. An ACP-issued `memory list` therefore lands in its invocation's record, because `list` is in the vocabulary (subplan 20).
- The open result carries the store id under the field name `memory`, the name the run results use. Subplan 17's text does not name that field, so the caller confirms it under Open.
- Dependencies: subplan 1 (`memoryStorePath` and `listMemoryStoreFiles`), subplan 3 (`readMemoryStoreCreated`, and the spec file it creates), subplan 5 (`validateMemoryArgs`), subplan 17 (the list and open results), and subplan 18 (the command this subplan changes). Subplan 18 lands first. This subplan imports nothing from subplans 2, 4, 6 to 16, or 20 and 21.

## Preserved behavior

1. The help table and the help pages stay one-to-one. Every row's first word has a page of that name, and every help page other than `commands` and `keys` has a row. Negative assertion: no row is added without a page, and no page is left without a row. Pinned by `src/commands.test.ts` "has a help page for each command row and no orphan command pages". The eight new rows all start with `memory`, which matches the one new page.
2. `sql file <path>` takes the text after `file` as the path, with interior spaces intact. Negative assertion: the path is never split at its spaces, and it is never truncated or quoted by the SQL browser. Pinned by `src/plugins/sql/activate.test.ts` "keeps interior and repeated spaces in the path value". `memory open` relies on this to pass the absolute store path unchanged.

## Assumptions

1. The `sql file` value is the rest of the text after the keyword, trimmed at the ends, so the path keeps its interior spaces: `src/plugins/sql/activate.ts:58` `const value = split === -1 ? '' : text.slice(split).trim();`, with the comment at `src/plugins/sql/activate.ts:48` "taken verbatim so a path with spaces survives".
2. The SQL browser's command is named `sql`: `src/plugins/sql/manifest.ts:16` `command: 'sql',`.
3. The command manager runs a command by name, from its text and the tab's label and index: `src/command/manager.ts:160` `async executeCommand(name: string, command: string, label: string, index: number): Promise<unknown> {`.
4. The manager picks the command by name and by its `match`, and plugin commands are in the registry: `src/command/manager.ts:179` `const cmd = findCommand(name, command);`, with `src/commands/index.ts:111` `export function findCommand(name: string, input: string): Command | undefined {` and `src/commands/index.ts:102` `...pluginCommandClaims.map((claim) => claim.command),`.
5. A disabled command is refused before it runs, and the refusal is returned and recorded: `src/command/manager.ts:172` `const refusal = refuseDisabledCommand(this.managers, name, command, label);`.
6. A file tab is titled with its basename minus `.sqlite`, so a store's tab is titled with its uuid: `src/plugins/sql/open-tab.ts:33` `const title = isPath ? path.basename(database).replace(/\.sqlite$/i, '') : database;`.
7. A command's `run` receives the typed text, the tab, the managers, and an optional invocation: `src/commands/types.ts:37` `run: (`, with `src/commands/types.ts:39` `tab: { label: string; index: number },`.
8. `appendCommandOutput` writes to the invocation's record when there is one: `src/command/append.ts:8` `invocation?: CommandInvocationContext,`, with `src/command/append.ts:10` `if (invocation) managers.tab.appendForInvocation(label, entry, invocation.invocationId);`.
9. `getDateStr` takes no argument and reads the clock: `src/datetime.ts:1` `export function getDateStr(): string {`, with `src/datetime.ts:2` `const now = new Date();`.
10. `getTimeStr` takes no argument, reads the clock, and appends milliseconds: `src/datetime.ts:9` `export function getTimeStr(): string {`, with `src/datetime.ts:15` `return \`${h}:${m}:${s}.${ms}\`;`.
11. The validator refuses a malformed store id with the store-id text before any other check: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:12` "The checks run in this fixed order: the store id (Requirement 3)", and `:13` "returns `Invalid memory store id "<id>".`".
12. `validateMemoryArgs(args)` returns a checked request or `{ error }`: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:11` "`validateMemoryArgs(args)` returns either a checked request or `{ error }`, never both."
13. `memoryStorePath(id)` returns the store path for a well-formed id and throws for a malformed one: `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md:17` "`memoryStorePath(id)` returns the absolute path", and `:18` "`memoryStorePath(id)` throws for a malformed id".
14. `listMemoryStoreFiles()` returns the absolute paths of the regular files named `<well-formed uuid>.sqlite`: `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md:20` "`listMemoryStoreFiles()` returns the absolute paths of the regular files named `<well-formed uuid>.sqlite`".
15. `readMemoryStoreCreated(filePath)` returns the stored `created` string, or `undefined` when the path is missing or the read fails: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:24` "`readMemoryStoreCreated(filePath)` returns the stored `created` string of an existing store file, or `undefined`."
16. The stored `created` value is an ISO 8601 UTC string from `new Date().toISOString()`: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:16` "Its `created` column holds the creation time as an ISO 8601 UTC string from `new Date().toISOString()`."
17. Subplan 17's parser returns a list result for `memory list` and an open result for `memory open`, and `list` takes no argument: `shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md:14` "a list result for `memory list`; an open result for `memory open`", and `:16` "`list` takes no argument, and `open` takes only the store id."
18. Subplan 18's command module exports `command: Command`, and it prints the usage text for a parsed list or open request until this subplan lands: `shared-orchestration-scoped-agent-memory-18-memory-command-core.md:21` "The command is one module, `src/commands/memory.ts`, that exports `command: Command`", and `:25` "A parsed `list` or `open` request prints the usage text in this subplan."
19. The help table's rows `mcp` and `models` are adjacent, so the eight new rows go between them: `help/commands.md:77` "| `mcp` |", and `help/commands.md:78` "| `models` |".
20. A help page is read from `help/<name>.md` and printed trimmed, so `help memory` prints `help/memory.md`: `src/help-pages.ts:56` `const pagePath = regularHelpPagePath(directory, \`${name}.md\`);`, and `src/help-pages.ts:59` `return { kind: 'page', text: readFileSync(pagePath, 'utf8').trim() };`.
21. A help page opens with a `###` heading of its command name: `help/roles.md:1` `### roles`, and the test `src/commands.test.ts:184` `expect(outputText('help shell').startsWith('### shell')).toBe(true);`.
22. The help-page test derives each command name from the first word of each table row: `src/commands.test.ts:326` `return cell ? [cell.split(' ', 1)[0].toLowerCase()] : [];`.
23. Node resolves local-time getters from a runtime change to `process.env.TZ`. Checked in planning on Node v24.22.2: with `TZ` set to `Asia/Tokyo`, `new Date('2026-11-30T14:02:11.482Z').getHours()` returned 23. The server project in `vitest.config` sets no pool, so the datetime and command tests use vitest's default pool.

## Existing functionality

1. The `sql file` form and its tab: `src/plugins/sql/activate.ts:17` "`sql file <path>` and `sql database <name>` open one database's tab".
2. Running a command by name with a tab's label and index: `src/command/manager.ts:160` `async executeCommand(`. The one existing caller is the reset message handler, `src/message/tabs.ts:47` `controller.managers.command.executeCommand('ask-reset', 'ask reset', label, controller.managers.tab.findIndex(label));`, which is the pattern for a nested dispatch.
3. Printing command output through the invocation-aware helper: `src/command/append.ts:4` `export function appendCommandOutput(`, used by `src/commands/roles.ts:36` `const append = (output: string) => appendCommandOutput(managers, tab.label, { input, output }, invocation);`.
4. The command module from subplan 18: `shared-orchestration-scoped-agent-memory-18-memory-command-core.md:21`, `src/commands/memory.ts` exporting `command: Command`.
5. The store listing from subplan 1: `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md:20`, `listMemoryStoreFiles()`.
6. The creation-time read from subplan 3: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:24`, `readMemoryStoreCreated(filePath)`.
7. The validator from subplan 5: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:11`, `validateMemoryArgs(args)`, which owns the store-id text.
8. The parser's list and open results from subplan 17: `shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md:14`.
9. An existence check with the same import the SQL browser uses: `src/plugins/sql/activate.ts:2` `import { existsSync } from 'node:fs';`, used at `src/plugins/sql/activate.ts:89` `if (!existsSync(database))`.
10. The help page format: `help/roles.md:1` `### roles`, with `**Usage**`, `**Use cases**`, and `**Examples**` sections.
11. The help table rows: `help/commands.md:77` `| \`mcp\` |` and `help/commands.md:78` `| \`models\` |`, where the new rows go.
12. The `Command` contract: `src/commands/types.ts:26` `export interface Command {`.

## Implementation steps

Every step names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves the tree green at that step.

1. Add `formatLocalDateTime` to `src/datetime.ts`, beside `getDateStr` and `getTimeStr`, and add `src/datetime.test.ts`, which is new. Run `$janissary/scripts/run.mjs check-diff`. Nothing calls the function yet, so the rest of the tree is unchanged.
2. Add `src/memory/list.ts` with `memoryStoreListText`, and add `src/memory/list.test.ts`. The module imports `formatLocalDateTime` from `../datetime.js` and the default `path` from `node:path` (the lint rule `unicorn/import-style` refuses a named `basename` import), and it takes its reader as a parameter. It imports no store module. Run `$janissary/scripts/run.mjs check-diff`.
3. Add `src/memory/open.ts` with `memoryOpenTarget`, and add `src/memory/open.test.ts`. The module imports `validateMemoryArgs` from `./validate.js`, `memoryStorePath` from `./directory.js`, and `existsSync` from `node:fs`. Run `$janissary/scripts/run.mjs check-diff`.
4. In `src/commands/memory.ts`, replace the usage text that subplan 18 prints for `list` and `open`. The list branch prints the output of `memoryStoreListText(listMemoryStoreFiles(), readMemoryStoreCreated)`. The open branch calls `memoryOpenTarget` with the parsed id. On `{ error }` it prints the text through `appendCommandOutput` with the invocation. On `{ path }` it returns the promise from `executeCommand` for the command text `sql file <path>`, the tab's label, and the tab's index. The module gains direct `.js` imports from `../memory/directory.js`, `../memory/store.js`, `../memory/list.js`, and `../memory/open.js`. It still names no `node:` module and calls no `initMemoryDirectory`. Extend `src/commands/memory.test.ts` as listed under Tests. Steps 4 and 5 land in one commit, and the check is `$janissary/scripts/run.mjs check-diff`.
5. Add `help/memory.md`, add the eight rows to `help/commands.md` between `mcp` and `models`, and add the `## Command` section to `product/specs/agent-memory.md`. The help-page test pairs every row with a page, so the rows and the page must land in the same commit as step 4. After `check-diff`, also run `npx vitest run src/commands.test.ts`, because check-diff's test selection may not reach a test that reads `help/`.

The file list is `src/datetime.ts`, `src/datetime.test.ts`, `src/memory/list.ts`, `src/memory/list.test.ts`, `src/memory/open.ts`, `src/memory/open.test.ts`, `src/commands/memory.ts`, `src/commands/memory.test.ts`, `help/memory.md`, `help/commands.md`, and `product/specs/agent-memory.md`. Every production file stays under the 200-line limit. `src/commands/memory.ts` is expected to land near 110 lines, and if it would pass 200 the list and open branches move into `src/memory/list.ts` and `src/memory/open.ts`, which already hold their logic, so no extraction is needed.

## UI design

1. `memory list` prints one line per store, newest first, in the tab's transcript, with the datetime in local time. A line reads like `2026-12-01 09:14:52  <uuid>` (source UI design item 8).
2. An empty store list prints `No memory stores.` (source UI design item 8).
3. `memory open <uuid>` opens a new SQL browser tab titled with the uuid. A refusal prints in the current tab and opens nothing. A successful open prints nothing in the current tab.
4. This subplan adds no key binding, component, or flag, so no client code changes.

## Tests

`src/datetime.test.ts` (new, colocated with `src/datetime.ts`):

- A stored UTC string prints its local date and clock as `YYYY-MM-DD HH:MM:SS`, with no milliseconds. The test sets `process.env.TZ` to a fixed zone and restores the old value in `afterEach`, so the expected line is exact (Requirement 1).
- A string that does not parse returns `undefined` (Requirement 4).

`src/memory/list.test.ts` (new, pure, with a fake reader that maps each file to a stored string or to `undefined`):

- Lines read `<datetime>  <uuid>` with two spaces, newest first (Requirements 1 and 6).
- Two stores with equal stored strings list by uuid, descending (Requirement 6).
- A file whose reader returns `undefined`, and a file whose string does not parse, are both left out (Requirements 3 and 4).
- No files, or only left-out files, produce exactly `No memory stores.` (Requirement 2).

`src/memory/open.test.ts` (new, with a temporary project directory set through `initMemoryDirectory`, cleaned up in `afterEach` as `src/state/reaper.test.ts` does):

- `ABC`, an uppercase uuid, and a 35-character id each return the store-id text and no path, and create no file (Requirement 9).
- A well-formed id with no file returns `No memory store "<id>".` (Requirement 10).
- A well-formed id with a file returns `{ path }` with the absolute path `<directory>/<id>.sqlite` (Requirement 11).

`src/commands/memory.test.ts`, extended. It uses a temporary project directory and a managers stub with `append` and `appendForInvocation` spies and a `command.executeCommand` spy, modeled on the `run` helper in `src/commands/roles.test.ts`. Stores are made through `openMemoryStore`, and the test sets each store's `meta.created` through its handle before closing, so the order is fixed.

- `memory list` prints this project's stores newest first, one line each, in the form Requirement 1 gives (Requirements 1 and 6).
- `memory list` with no stores prints `No memory stores.` (Requirement 2).
- A file named `<uuid>.sqlite` that holds a SQLite database with a `records` table and no `meta` table is left out, and after listing no `-wal` or `-shm` file exists beside any store (Requirements 4 and 5).
- `memory list x` prints the usage text and lists nothing (Requirement 7).
- After `initMemoryDirectory` points at a second project directory, `memory list` shows only that directory's stores (Requirement 13).
- `memory open ABC` prints the store-id text and records no `executeCommand` call (Requirement 9).
- `memory open` with a well-formed id that has no file prints `No memory store "<id>".` and records no call (Requirement 10).
- `memory open <id>` for an existing store records one call with the name `sql` and the text `sql file <absolute path>`, with the tab's label and index. The test uses a project directory whose name contains a space, so the path must pass through unchanged (Requirements 11 and 13).
- A `memory list` line run with an invocation sends its output to `appendForInvocation` (Design decisions, output routing).

Requirement 12 is the manager's behavior. It is pinned by the disabled-command cases in `src/command/manager.test.ts` (lines 771 to 893), and this subplan adds no test for it. Requirement 14 is pinned by subplan 20's vocabulary test. Requirements 15 to 17 are documentation, checked by reading under Verification.

The existing tests `src/commands.test.ts` "has a help page for each command row and no orphan command pages" and `src/plugins/sql/activate.test.ts` "keeps interior and repeated spaces in the path value" must keep passing (Preserved behavior 1 and 2).

## Out of scope

- The ACP vocabulary, the default grants, and the ACP tool-table entry, which keep `memory open` out (subplan 20).
- Remote listing or remote opening from a local command (source: "Always act on local stores").
- `memory delete`, `memory export`, and record counts in `memory list`, which the source plan excludes.
- Checking that an existing file is a readable store before it opens. The SQL browser reports its own error.
- Any change to `getDateStr`, `getTimeStr`, the `sql` command, its forms, or its refusals.
- User documentation under `documentation/`, which belongs to `update-documentation.md`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes at each step's commit. Run `npx vitest run src/commands.test.ts` after step 5. The help-page test "has a help page for each command row and no orphan command pages" passes, because each of the eight new rows has the first word `memory` (`src/commands.test.ts:326`), and `help/memory.md` is the one page with that name.
2. Reading check: open `help/commands.md` and confirm the eight `memory` rows sit between `mcp` and `models`, in this order: `memory`, `memory get`, `memory list`, `memory open`, `memory record`, `memory remove`, `memory search`, `memory update`. Open `help/memory.md` and confirm it starts with `### memory` and covers all seven forms. Open `product/specs/agent-memory.md` and confirm a `## Command` section lists the seven forms. Open `src/commands/memory.ts` and confirm it imports no `node:` module and calls no `initMemoryDirectory`. A failure looks like a row out of order, a form missing from the spec, or a `node:` import in the command file.
3. Concrete manual check in the running app: run `memory list` in a tab and expect the newest store as the first line, shaped like `YYYY-MM-DD HH:MM:SS  <uuid>` with today's local date. Run `memory open <uuid>` and expect a SQL browser tab titled with the uuid. Run `memory open 00000000-0000-0000-0000-000000000000` and expect `No memory store "00000000-0000-0000-0000-000000000000".` with no new tab. Run `memory open ABC` and expect `Invalid memory store id "ABC".`. Run `help memory` and expect the page. A failure looks like a list out of order, a line with no uuid, a new tab for a missing store, or a help page that does not print.
