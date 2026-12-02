# Add the six memory commands to the ACP vocabulary and the default ask and tell grants

**Complexity: 6/10** — ~21 added lines, 5 edited files, 15 requirements, 18 scenarios (p=6.06)

## Goal

This is subplan 20 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. An ACP agent can issue `memory` lines the same way it issues `question` lines, but only under the grants that a role gives it. This subplan adds the six memory commands to the published vocabulary, gives the default `ask` role three of them and the default `tell` role all six, and adds the caller-side tool entry that owns those lines, so an agent's `memory` line gets answered instead of being treated as a mistake. The line recognizer and primer come from subplan 17, and the commands the grants run come from subplans 18 and 19. `memory open` stays human-only and is in none of these lists.

## Requirements

1. `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts` gains the six entries `memory record`, `memory search`, `memory get`, `memory update`, `memory remove`, and `memory list`, in that order, immediately before `notify` (source requirement 50, "Yes: add memory commands to the vocabulary and default grants").
2. `memory open` is not a vocabulary entry, so `nativeCommandName` and `nativeCommandTool` return nothing for a `memory open` line (source requirement 50, "human-only").
3. `nativeCommandTool` returns `memory` for each of the six vocabulary names, so the prefix does not fall through to `question` (source Assumption 13 and the design decision on the native tool owner).
4. `memory` is a member of `APPLICATION_COMMAND_NATIVE_TOOLS`, so the six native Commands rows, whose `nativeTool` comes from `nativeCommandTool`, pass the Commands payload guard.
5. The default `ask` role grants `memory search`, `memory get`, and `memory list`, placed immediately before its `notify` grant (source requirement 51).
6. The default `tell` role grants all six memory commands, placed immediately before its `notify` grant (source requirement 52).
7. The caller-side `memory` entry in the ACP tool table sits after the `notify` entry and before the database fall-through entry (source design decision on the tool table entry).
8. The `memory` entry is in the table only when the role grants at least one of the six commands, as every other owner is (Existing functionality 4).
9. The `memory` entry's `match` is `nativeCommandTool(command) === 'memory'`, its primer is `MEMORY_PRIMER`, and its `runsOn` is `'caller'`.
10. The entry's `isCommandLine` returns true for a line whose first word is `memory` and whose second word is one of the six action words, through `isMemoryCommandLine` from subplan 17. It reads nothing past the second word, so a `memory record` line with a malformed argument list is still owned and the command answers it with the usage text (source requirement 43).
11. A reply line that is a memory line under a granted memory command is owned by the memory entry and runs on the caller side (source Assumption 14 and requirement 50).
12. A memory line for a command the role does not grant, under a role that grants some other memory command, is owned by the memory entry and refused by the gate with `Command not allowed for role "<role>": memory record.`
13. A `memory open` line and a `memory bogus` line are owned by no tool, so the reply is a correctable mistake and never reaches the gate (source Assumption 14 and requirement 50).
14. The vocabulary, grant lists, and counts go from 29 to 35 commands, from 21 to 24 `ask` grants, and from 28 to 34 `tell` grants (source requirements 50 to 52).
15. The docs list the new grants and counts in `help/ask.md`, `help/tell.md`, `help/roles.md`, `product/specs/roles.md`, `product/specs/acp.md`, and `product/specs/application-commands.md`, as source implementation step 5 names them (source requirement 50).

## Design decisions

- The vocabulary entries are literal strings in the published list, not generated, so the list stays readable and the existing order test pins its exact order (Existing functionality 1).
- `ask` gets the three read commands and `tell` gets all six, as source requirements 51 and 52 settle. `memory list` only reads, which is why `ask` gets it beside the other two reads. `memory open` is in no list, because it opens a tab for a person (source requirement 50).
- No other default role changes. `planning`, `research`, `code review`, `implementation`, `documentation`, and `user-interface` keep their lists, because Assumptions 2 and 3 cover only the `ask` and `tell` entries.
- The memory entry takes the caller-side shape of the `notify` entry (Existing functionality 6, Assumption 6), and its `isCommandLine` follows the `question` entry's pattern (Existing functionality 5).
- `MEMORY_PRIMER` is static and not filtered by grant, the way `QUESTION_PRIMER` is (Existing functionality 7). The `file` and `web` primers are filtered, but the allow-list line that `toolPrimer` appends already names what the role may run. So an `ask` agent reads about `memory record` and sees that it is not allowed, the same way an agent granted one `question` form reads all five.
- The entry goes between `notify` and the database entry, because the table takes the first `match` in order and the database entry matches every command (Existing functionality 3, Assumption 6).
- The `memory` branch in `nativeCommandTool` copies the `db ` branch and sits before the `question` fall-through (Existing functionality 2, Assumption 4).
- The vocabulary, the owner, the tool entry, and their tests land in one commit, because any one of them alone breaks a test that already exists (Implementation steps).
- Dependencies: subplan 17 (`shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md`) gives `isMemoryCommandLine` and `MEMORY_PRIMER`. Subplan 18 (`shared-orchestration-scoped-agent-memory-18-memory-command-core.md`) gives the five store actions, and subplan 19 (`shared-orchestration-scoped-agent-memory-19-memory-list-and-open.md`) gives `memory list`. All three land before this subplan.

## Preserved behavior

1. `notify` stays the last entry of `NATIVE_ACP_COMMANDS` and appears once. Negative assertion: the six memory entries must not be appended after it, and `notify` must not be added a second time. Pinned by `src/acp/native-commands.test.ts` "appends notify once as the last ordered entry".
2. The default `tell` role still grants every native command except `tab`, in vocabulary order, ending with `notify`. Negative assertion: the six memory grants must not break that equality or the order. Pinned by `src/plugins/roles/roles-file.test.ts` "creates eight default roles with the exact ask, tell, and user-interface entries and grants", whose counts and literal lists this subplan updates.
3. The database entry stays the last tool in the table. Negative assertion: no tool may be placed after the database entry, whose `match` accepts every command. Pinned by `src/acp/tool-table.test.ts` "keeps the database entry last when it is included".
4. A `question` line keeps the `question` owner, and the new `memory` branch must not catch it. Negative assertion: no `question ...` line may return `memory` or lose its owner. Pinned by `src/acp/native-commands.test.ts` "assigns %s to %s, including trailing arguments", through its `question ask How are you?` row.
5. A saved `ask` or `tell` role keeps the grants it lists, and reading the roles file does not add the memory grants to it. Negative assertion: no saved role is rewritten with new grants. Pinned by `src/plugins/roles/roles-file.test.ts` "leaves a saved ask and tell role with older default grants untouched on disk".

## Assumptions

1. The published vocabulary is one array, `src/plugins/roles/shared.ts:3` `export const NATIVE_ACP_COMMANDS = [`, and its last entry is `src/plugins/roles/shared.ts:32` `'notify',`, after `'tab',` on line 31.
2. The default `ask` grant list ends with `notify`: `src/plugins/roles/default-roles.ts:50` `'roles list', 'notify',`, in the role declared at `src/plugins/roles/default-roles.ts:38` `name: 'ask',`.
3. The default `tell` grant list ends with `notify`: `src/plugins/roles/default-roles.ts:67` `'roles list', 'subagent', 'notify',`, in the role declared at `src/plugins/roles/default-roles.ts:54` `name: 'tell',`.
4. A native name whose prefix no branch recognizes returns `question`: `src/acp/native-commands.ts:29` `return 'question';`.
5. A reply line is owned only when some granted tool accepts it: `src/acp/tool-table.ts:202` `return tools.some((tool) => tool.isCommandLine(line));`.
6. The `notify` caller-side entry comes right before the database fall-through: `src/acp/tool-table.ts:109` `owner: 'notify',`, and `src/acp/tool-table.ts:118` `owner: 'database',`.
7. The native tool names are one tuple, `src/shared/application-commands.ts:1` `export const APPLICATION_COMMAND_NATIVE_TOOLS = [`, and `src/acp/native-commands.ts:5` `export type NativeCommandTool = ApplicationCommandNativeTool;` takes its type from that tuple, so adding `memory` to the tuple widens the return type of `nativeCommandTool`.
8. Each vocabulary name becomes a native Commands row whose `nativeTool` is `nativeCommandTool(name)`: `src/application-commands.ts:52` `nativeTool: nativeCommandTool(name) });`.
9. The Commands payload guard accepts a native tool only from that tuple: `src/plugins/commands/shared.ts:56` `return typeof value === 'string' && NATIVE_TOOLS.has(value);`, where `NATIVE_TOOLS` is built from the tuple at `src/plugins/commands/shared.ts:48`.
10. A fenced block starts a command only when its first words are a native name: `src/acp/command-block.ts:54` `const name = nativeCommandName(line.replace(/^\//, ''));`. A block with no command start is a mistake before any tool sees it: `src/acp/command-block.ts:67` `if (starts.length !== 1) return { kind: 'mistake', commands: starts.length };`.
11. The line recognizer and the primer do not exist in this repository yet. Subplan 17 adds them to `src/memory/command.ts`: `shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md:37`, "`isMemoryCommandLine(line)` returns true when the line's first word is `memory`", and line 38, "`MEMORY_PRIMER` is a list of lines".
12. The five store actions run through the command subplan 18 adds at `src/commands/memory.ts`, and `memory list` runs through subplan 19: `shared-orchestration-scoped-agent-memory-18-memory-command-core.md:79`, "Add `src/commands/memory.ts`", and `shared-orchestration-scoped-agent-memory-19-memory-list-and-open.md:11`, "`memory list` prints one line per local store".
13. Today the vocabulary has 29 entries and the default `ask` and `tell` lists have 21 and 28, which `src/plugins/roles/roles-file.test.ts:108` `expect(NATIVE_ACP_COMMANDS).toHaveLength(29);` and `src/plugins/roles/roles-file.test.ts:102` `expect(file['ask'].commands).toHaveLength(21);` pin.
14. The docs disagree with the code on the default grant counts today. `product/specs/acp.md:164` says "ask grants seventeen commands" and "tell grants twenty-four", and `product/specs/acp.md:298` says the built-in `tell` role grants `file patch` "with twenty-four commands". The code has 21 and 28 grants, so these lines are stale before this change.

## Existing functionality

1. The published vocabulary and its order: `src/plugins/roles/shared.ts:3` `export const NATIVE_ACP_COMMANDS = [`.
2. The native tool name function and its prefix branch: `src/acp/native-commands.ts:19` `export function nativeCommandTool(command: string): NativeCommandTool | undefined {`, with the `db ` branch at `src/acp/native-commands.ts:22` `if (native.startsWith('db ')) return 'database';`.
3. The table's first-match rule: the comment at `src/acp/tool-table.ts:42` "**first match over an ordered array**", which makes the database entry the fall-through.
4. The grant-gated owner filter: `src/acp/tool-table.ts:128` `.filter(({ owner }) => allowed.some((command) => nativeCommandTool(command) === owner))`, so an owner's entry exists only when a granted command maps to it.
5. The question entry as the model for the `isCommandLine` pattern: `src/acp/tool-table.ts:61` `owner: 'question',`, with `src/acp/tool-table.ts:65` `isCommandLine: (line) => isQuestionCommandLine(line),`.
6. The notify entry as the model for the caller-side shape: `src/acp/tool-table.ts:109` `owner: 'notify',`, with `src/acp/tool-table.ts:114` `runsOn: 'caller',`.
7. The static question primer and the allow-list line: `src/acp/tool-table.ts:63` `primer: QUESTION_PRIMER,`, and `src/acp/tool-table.ts:145` "`Only these commands are allowed: ${allowed.join(', ')}.`". The grant-filtered counterpart is `src/acp/tool-table.ts:72` `primer: filePrimer(allowed),`.

## Implementation steps

Every step names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves the tree green.

1. Make one commit with the code edits below and the test edits they break. Build and check it with `$janissary/scripts/run.mjs check-diff`. The edits are these, in this order.
   - `src/shared/application-commands.ts:1`: add `'memory'` to `APPLICATION_COMMAND_NATIVE_TOOLS`, after `'notify'`.
   - `src/plugins/roles/shared.ts:32`: insert the six literal strings before `'notify',`, in the order of Requirement 1.
   - `src/plugins/roles/default-roles.ts:50` and `:67`: insert `memory search`, `memory get`, and `memory list` before `'notify'` in `ask`, and all six before `'notify'` in `tell`.
   - `src/acp/native-commands.ts`: after the `notify` branch at line 28, add a `memory` branch that returns `'memory'` for a name starting with `memory ` (with the space), as the `db ` branch at line 22 does.
   - `src/acp/tool-table.ts`: import `isMemoryCommandLine` and `MEMORY_PRIMER` from `../memory/command.js` in the import block, and add the memory entry after the `notify` block (which ends at line 116) and before the `database` block. Its `owner` is `'memory'`, its primer is `MEMORY_PRIMER`, its `match` and `isCommandLine` follow Requirements 9 and 10, and its `runsOn` is `'caller'`.
   - The tests named under Tests, updated in the same commit.

   The vocabulary, the owner, and the tool entry must land together. `src/acp/native-commands.test.ts` "recognizes every native command through both the name recognizer and the tool table" requires exactly one owned tool for each vocabulary name, so a name with no owner, or an owner with no entry, fails it. `src/plugins/roles/roles-file.test.ts` compares the `tell` list with the vocabulary, so the grants must land with the vocabulary too.

   `src/acp/tool-table.ts` is 206 raw lines and about 176 counted lines by the project's `max-lines` rule. The entry and the import add about eleven, so it stays under 200 without an extraction. `src/plugins/roles/shared.ts` gains six lines and is about 161 counted lines.
2. Update the documentation listed in Requirement 15 in one pass, with `$janissary/scripts/run.mjs check-diff` as the build command and the check that the tree stays green. The edits are these.
   - `help/ask.md:26` and `help/roles.md:17` name the three ask reads in their prose.
   - `help/tell.md:26` changes "twenty-eight of the twenty-nine" to "thirty-four of the thirty-five" and lists the six memory commands with the others.
   - `product/specs/roles.md:70` to `:72` names the three ask reads and the six tell memory commands, and counts ask as twenty-four and tell as thirty-four. The line at `:121` changes "twenty-nine" to "thirty-five".
   - `product/specs/acp.md:107` lists the memory entry after `notify` and before the database entry. `:164` and `:298` take the new counts.
   - `product/specs/application-commands.md` changes its "twenty-nine commands" sentence to "thirty-five" (the plan missed that count when written). It also gains a sentence beside its native-row paragraphs (lines 9 to 17) that says the six `memory` rows have the parent `memory` and their own Enabled and Agent access settings, and that `memory open` has no native row.

## UI design

1. The Commands tab lists the six rows, because `src/application-commands.ts:49`, `for (const name of NATIVE_ACP_COMMANDS) {`, builds one native row for each vocabulary entry.
2. The roles editor offers the six commands in its command picker, because `src/plugins/roles/activate.ts:82`, `nativeCommands: [...NATIVE_ACP_COMMANDS],`, sends the vocabulary to it (source UI design item 7 covers keyboard handling, which this subplan does not change).
3. No key binding is added, so `help/keys.md` does not change.

## Tests

- `src/acp/native-commands.test.ts`:
  - "publishes the ordered command vocabulary" gains the six entries before `notify` (Requirement 1).
  - The `it.each` "assigns %s to %s, including trailing arguments" gains rows `['memory record <id> "x"', 'memory']` and `['memory list', 'memory']` (Requirement 3).
  - A new case asserts that `memory open <id>` has no native name and no tool (Requirement 2).
  - The existing "recognizes every native command through both the name recognizer and the tool table" covers one owner for each new name with no edit (Requirement 7).
- `src/acp/tool-table.test.ts`:
  - "keeps the existing table order and appends the canonical allow-list" expects `MEMORY_PRIMER` between `NOTIFY_PRIMER` and `DB_PRIMER` (Requirements 7 and 9).
  - A new case: a grant of `memory search` alone builds one caller-side tool whose primer is `MEMORY_PRIMER` (Requirements 8 and 9).
  - A new case: a grant list with no memory command builds no memory tool (Requirement 8).
  - A new case in the `toolExtractor` block: a `memory record` block under a memory grant is owned by the memory tool (Requirement 11).
  - A new case: a `memory record` block with no content is still owned, so the command answers it with usage text (Requirement 10).
  - A new case: a `memory open` block and a `memory bogus` block are each a mistake (Requirement 13).
  - A new case in the `gateCommand` block, modeled on the role-refusal test at `src/acp/tool-table.test.ts:230`: a snapshot granting only `memory search` refuses a `memory record` line with `Command not allowed for role "ask": memory record.` (Requirement 12).
  - "runs the file and web entries on the workspace and the others on the caller side" gains one more `'caller'` for the memory entry, between the `notify` and database entries. The full-grant table now has nine entries.
  - "keeps the database entry last when it is included" passes unchanged (Preserved behavior 3).
- `src/acp/ask-role.test.ts`: the literal `ASK_COMMANDS` and `TELL_COMMANDS` lists at the top of the file gain the same memory grants, in the same positions, as the default roles. The file was missed when the plan was written; its `readRoleSettings` and `knownRoleSettings` cases compare the built-in `ask` and `tell` grants to these lists, so they fail until the lists match.
- `src/plugins/roles/roles-file.test.ts`:
  - "creates eight default roles with the exact ask, tell, and user-interface entries and grants" gains the memory grants in its literal `ask` and `tell` lists, and its counts change to 24, 34, and 35 (Requirements 5, 6, and 14). The same change updates the count assertions at lines 102, 103, 108, 128, and 130 of that file.
  - Preserved behavior 5 is pinned by the existing "leaves a saved ask and tell role with older default grants untouched on disk", which needs no edit.
- No edit needed: `src/plugins/commands/domains.test.ts` "accepts every declared kind, native tool, and source" loops over `APPLICATION_COMMAND_NATIVE_TOOLS`, so `memory` is covered once it is added (Requirement 4). `src/application-commands.test.ts:148` derives its count from `NATIVE_ACP_COMMANDS.length`.
- `web/src/plugins/roles/RolesTab.test.tsx`: the `hides Add command when all native commands are present` case asserts `NATIVE_ACP_COMMANDS` has length 29 and changes to 35, and the `offers subagent in appended vocabulary order` case expects `tab` at `length - 2` and `subagent` at `length - 3`, which become `length - 8` and `length - 9` because the six memory names now sit between them and `notify`. The file was missed when the plan was written; the web tests it belongs to run with the web project, not with the server tests the plan names.
- Requirement 15 changes documentation only and gets no test.

## Out of scope

- Granting any memory command to a shipped agent-run skill sidecar. An `agent` run reaches memory commands only through a sidecar that grants them (source Assumption 19).
- Granting memory to any default role other than `ask` and `tell`.
- Migrating existing roles files, which keep the grants they list (Preserved behavior 5).
- Any change to the ACP gate or permission rules beyond the new owner entry.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Reading check: open `src/plugins/roles/shared.ts` and confirm the last entry is `notify`, with the six memory entries before it in the order given. Open `src/plugins/roles/default-roles.ts` and confirm `ask` has three memory grants and `tell` has six, none of them `memory open`. Open `src/acp/tool-table.ts` and confirm the memory entry sits between the `notify` and `database` entries. Open `help/tell.md:26` and `product/specs/roles.md:70` and confirm they say thirty-four of thirty-five, open `product/specs/roles.md:72` and confirm it says thirty-five entries, and open `product/specs/acp.md:164` and `:298` to confirm they carry the new counts. A failure looks like `memory open` in any list, `notify` not last, the database entry not last, or an old count left behind.
3. Concrete manual check: with no saved roles file, so the default `tell` role applies, send `tell` with a prompt that asks the model to answer with one `janissary` block holding `memory list`. Expect the command to run and print the store lines, or `No memory stores.` if there are none. Then send a prompt that asks for a block holding `memory open <uuid>`. Expect a correctable mistake from the model, and no SQL tab. Then send `ask` with a prompt that asks for a block holding `memory record "x"`. Expect the gate's refusal, `Command not allowed for role "ask": memory record.`, as the result the model gets back, not a mistake correction. A failure looks like a `memory open` block running, a `memory list` block reported as a mistake under `tell`, or a `memory record` block under `ask` reported as a mistake instead of refused by the gate.
