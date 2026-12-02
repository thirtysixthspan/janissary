# Add the memory command's five runner forms and usage text in any tab

**Complexity: 4/10** — ~38 added production lines, 2 existing files edited (command registry and forms table), 7 requirements, 9 test scenarios (p=5.19)

## Goal

This is subplan 18 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. Every memory action that an agent can run over MCP gets a typed command with the same name, so a person can run `memory search <uuid> "question args"` in any tab and read the same JSON the agent gets. This subplan covers the five forms that call the runner, `record`, `search`, `get`, `update`, and `remove`, plus the usage text for anything malformed. The `list` and `open` forms, which read the disk for a person and open a tab, come in subplan 19. Until then this command prints the usage text for them.

## Requirements

1. `memory record`, `memory search`, `memory get`, `memory update`, and `memory remove` print the same compact JSON text, or the same error text, that the MCP tool returns for the same arguments. The command passes its parsed request through `validateMemoryArgs` and `runMemoryAction` (subplans 5 and 7). Source requirement 42.
2. A malformed `memory` command, including a bare `memory`, prints the seven-line usage text from subplan 17 verbatim. Source requirement 43.
3. The command is registered in the command registry right after `mcp`, and its seven forms are declared in the forms table, with `memory record` first, so the Commands tab lists them. Source Existing functionality 12 and 13, and the design decision "Each action has a parallel `memory` command." ACP grants come later, in subplan 20.
4. Typed commands act on the local project's stores. A `memory` command never reads a remote host's `.janissary/memory/`. Source requirement 57 and the user answer "Always act on local stores" under source requirement 42.
5. The command prints its text through `appendCommandOutput`, so the output lands in the tab's transcript like other command output. Long JSON wraps like other output. Source UI design item 8.
6. Until subplan 19 lands, a parsed `memory list` or `memory open` prints the usage text, because this subplan adds no list or open behavior. Source requirement 46 says `list` is not on MCP, which subplan 5 already enforces.
7. A line belongs to this command when its first word is `memory` in any letter case, so a bare `memory`, `memory bogus`, and `MEMORY record` all reach it, while `memoryfoo` does not. Subplan 17 Requirement 10 makes a first word other than `memory` malformed, and source requirement 43 covers the usage text.

## Design decisions

- The command is one module, `src/commands/memory.ts`, that exports `command: Command` the way `src/commands/roles.ts` does (Assumption 6). Its `name` is `memory`, its `match` and `samples` are as described below, and its `run` takes the typed line, the tab's `{ label, index }`, the managers, and the optional invocation. The logic is parse, branch on the result, then print.
- `match` is true when the line's first word is `memory` in any letter case and the word ends at whitespace or at the end of the line. That is the anchored, case-insensitive shape of `question`'s match (Assumption 8). The registry decides routing by the first entry whose `match` accepts the line (Assumption 7), so this match must claim its own lines and no earlier entry may claim them.
- Every outcome of `run` goes through `appendCommandOutput` with `{ input, output }`, as `roles list` does. The branches are these:
  - A parse refusal `{ error }` prints its error text, which is the usage text.
  - A parsed `list` or `open` request prints the usage text in this subplan.
  - Any other parsed request goes to `validateMemoryArgs` first. A `{ error }` from the validator prints its text and stops, so the runner never sees an unchecked request.
  - A checked request goes to `runMemoryAction`, and the command prints the returned `text`. The returned `isError` changes nothing in the output, because a transcript entry carries no error flag (Assumption 15). The text is the same bytes the MCP tool returns.
- The parser's result is the union subplan 17 defines (Assumption 9). This command tells a run request from the other two success results by the `action` field. A run request carries one of the five run actions. The list and open results carry `list` and `open`. If subplan 17's type does not put an `action` field on those two results, subplan 17 gets that field before this subplan lands, because this branch depends on it.
- The forwarded invocation matters for ACP. An ACP-issued line carries an invocation, and `appendCommandOutput` records an entry that has one under its invocation id (Assumption 4). That is how an agent's `memory` output reaches the agent. A typed line has no invocation, so its text lands in the tab's transcript.
- The command never reads a path and never calls `initMemoryDirectory`. The local directory is set at boot by the `memory` entry in `STATE_DIRECTORY_ENTRIES` (Assumption 14), so every typed line runs against this project's `.janissary/memory/`. A remote host's store sits on that host, and this process never opens it (source requirement 57).
- The samples are seven strings, one per form, with placeholders where arguments go, in the forms table's order. The priority test in `src/commands.test.ts` (Assumption 16) checks that each sample reaches this command. The Commands tab does not read the samples. It reads the forms table.
- The forms table gets one `memory` key that lists the seven forms in grammar order: `memory record`, `memory search`, `memory get`, `memory update`, `memory remove`, `memory list`, `memory open`. The parity test in `src/application-commands.parity.test.ts` (Assumption 18) fails for a registered command with no forms entry. The same test file's "keeps no declaration for a command outside the registry" fails for an entry with no command. So the registration and the forms entry land together (Implementation steps).
- This subplan adds no help page and no row in `help/commands.md`. The test "has a help page for each command row and no orphan command pages" (Assumption 17) compares the help pages with the command rows, so a page without a row fails it. Subplan 19 adds the page and the row together.
- Dependencies: subplan 1 (`initMemoryDirectory`, used by the tests), subplan 5 (`validateMemoryArgs`), subplan 7 (`runMemoryAction`, which reaches the store through subplans 3 and 4), and subplan 17 (`parseMemoryCommand` and `MEMORY_USAGE`). All of them come before this one. Subplan 19 extends this command, and subplan 20 adds the ACP vocabulary entries. Nothing here imports from either.

## Preserved behavior

1. Every existing command still answers its own declared samples. Negative assertion: no line that an existing command declares routes to `memory`, and no `memory` line routes to another command. Pinned by `src/commands.test.ts` "routes every declared sample to the command that declares it".
2. The `mcp` command still claims only the bare word `mcp`. Negative assertion: a `memory` line never reaches the `mcp` command, and adding `memory` after `mcp` does not change what `mcp` matches. Pinned by `src/commands/mcp.test.ts` "matches no form with extra words or another command".

## Assumptions

1. The registry imports each command by name and lists the core commands in one array: `src/commands/index.ts:41` `import { command as mcp } from './mcp.js';`, and `src/commands/index.ts:48` `export const coreCommands: Command[] = [`.
2. The array's `mcp` entry sits at `src/commands/index.ts:90` `  mcp,`, with `  roles,` at line 92. The new `memory,` entry goes on the line after `mcp,`.
3. The forms table is a record keyed by command name, one entry per command: `src/commands/forms.ts:14` `mcp: { name: 'mcp', forms: ['mcp'] },`.
4. `appendCommandOutput` routes an entry that has an invocation to the invocation's own record: `src/command/append.ts:4` `export function appendCommandOutput(`, whose body contains `if (invocation) managers.tab.appendForInvocation(label, entry, invocation.invocationId);`.
5. A command that prints text calls `appendCommandOutput` from its `run`: `src/commands/roles.ts:36` `const append = (output: string) => appendCommandOutput(managers, tab.label, { input, output }, invocation);`.
6. The `Command` contract is `src/commands/types.ts:26` `export interface Command {`, and its `run` takes the tab as `src/commands/types.ts:39` `tab: { label: string; index: number },`.
7. The registry dispatches by first match: `src/commands/priority.ts:19` `const winner = commands.find((candidate) => candidate.match(input));`.
8. The anchored, case-insensitive first-word match is `src/commands/question.ts:38` `match: (command_) => /^question\s+(ask|approve|choose|pick|batch)\b/i.test(command_),`.
9. Subplan 17 defines the parser as a pure function returning a run, list, or open result, or `{ error }`: `shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md:14`, "`parseMemoryCommand(input)` is a pure function in `src/memory/command.ts`".
10. Subplan 17 makes the usage text the malformed-command result, and a first word other than `memory` is malformed: `shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md:20`, "as the seven-line `MEMORY_USAGE` string".
11. Subplan 17's run result carries the MCP field names, `action` among them: `shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md:50`, "A run result carries the argument object that `validateMemoryArgs` in `src/memory/validate.ts` takes".
12. The validator returns a checked request or an error: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:11`, "`validateMemoryArgs(args)` returns either a checked request or `{ error }`, never both."
13. The runner returns the text and the error flag: `shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md:11`, "`runMemoryAction(request)` returns `{ text, isError }`."
14. The directory module registers its init in the state registry: `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md:25`, "The `memory` entry in `STATE_DIRECTORY_ENTRIES` has an init that calls `initMemoryDirectory` with the project directory."
15. A transcript entry has no error flag: `src/tab/types.ts:30` `export type LogEntry = RenderablePayload & {`, whose fields include `input: string;` and `output: string;`.
16. The priority test runs each command's samples through the registry: `src/commands.test.ts:58` `it('routes every declared sample to the command that declares it', () => {`.
17. The help-page test compares the help pages with the command rows: `src/commands.test.ts:321` `it('has a help page for each command row and no orphan command pages', () => {`.
18. The forms parity test checks every core command: `src/application-commands.parity.test.ts:10` `it('declares forms for every core command except the shell plugin', () => {`.

## Existing functionality

1. The `Command` contract: `src/commands/types.ts:26` `export interface Command {`.
2. The command registry: `src/commands/index.ts:48` `export const coreCommands: Command[] = [`, with the `mcp` entry the new one follows at `src/commands/index.ts:90`.
3. The forms table: `src/commands/forms.ts:14` `mcp: { name: 'mcp', forms: ['mcp'] },`.
4. The print helper: `src/command/append.ts:4` `export function appendCommandOutput(`.
5. A command that prints text: `src/commands/roles.ts:31` `export const command: Command = {` (`roles list`, through `appendCommandOutput`).
6. The parser from subplan 17: `shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md:14`, `parseMemoryCommand(input)`.
7. The validator from subplan 5: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:11`, `validateMemoryArgs(args)`.
8. The runner from subplan 7: `shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md:11`, `runMemoryAction(request)`.
9. The memory directory's state registry entry from subplan 1: `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md:25`, `STATE_DIRECTORY_ENTRIES`.
10. A command test's stub: `src/commands/roles.test.ts:38` `function run(input: string, models: Record<string, string[]> = {}) {`, which spies on `append`.

## Implementation steps

Every step names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves the tree green at that step.

1. Add `src/commands/memory.ts` as Design decisions describes. It imports `Command` from `./types.js`, `appendCommandOutput` from `../command/append.js`, `MEMORY_USAGE` and `parseMemoryCommand` from `../memory/command.js`, `validateMemoryArgs` from `../memory/validate.js`, and `runMemoryAction` from `../memory/actions.js`, each as a direct import with its `.js` extension. The module names no `node:` module, calls no store function, and calls no `initMemoryDirectory`. Run `$janissary/scripts/run.mjs check-diff`. Nothing reaches the module yet, so the tree stays green.
2. In `src/commands/index.ts`, import `command as memory` from `./memory.js` beside the `mcp` import, and list `memory,` directly after `mcp,` in `coreCommands`. In `src/commands/forms.ts`, add the `memory` key after the `mcp` entry, with the seven forms in grammar order. Run `$janissary/scripts/run.mjs check-diff`. Steps 1 and 2 must land in the same commit, because the parity test fails for a registered command with no forms entry and the reverse, and the registry priority test fails for a sample that no command claims.
3. Add `src/commands/memory.test.ts` as listed under Tests. Run `$janissary/scripts/run.mjs check-diff`.

No existing test counts the registry entries, so no existing test changes. The file list is `src/commands/memory.ts`, `src/commands/index.ts`, `src/commands/forms.ts`, and `src/commands/memory.test.ts`, all inside this subplan's scope.

## UI design

1. Typed command output appears in the tab's transcript as plain output lines, like `roles list` output.
2. An empty search prints `[]`, and long JSON wraps like other command output (source UI design item 8).
3. This subplan adds no key binding, no component, and no flag, so no client code changes.

## Tests

`src/commands/memory.test.ts`, using a temporary project directory set through `initMemoryDirectory` from subplan 1, and a managers stub with an `append` spy modeled on the `run` helper in `src/commands/roles.test.ts`:

- Each of the five run forms prints the same text as calling `runMemoryAction` directly with the same arguments on the same store (Requirement 1).
- A line whose store id is malformed prints the validator's `Invalid memory store id "<id>".` text and creates no file (Requirement 1, through the validator).
- A malformed line and a bare `memory` each print the seven usage lines verbatim (Requirement 2).
- `memory list` and `memory open` each print the usage text in this subplan (Requirement 6).
- A runner refusal, `memory get <uuid> 1` on a store with no record 1, prints `No memory 1 in store <uuid>.` unchanged (Requirement 1, through the `isError` path).
- The command list has `memory` immediately after `mcp`, and the forms entry lists the seven forms with `memory record` first (Requirement 3).
- The first-word claim: `MEMORY record` and a bare `memory` reach this command, and `memoryfoo` does not (Requirement 7).
- A record written under one project directory is not found from another: a `get` after `initMemoryDirectory` points at a second directory returns the not-found text for that store id (Requirement 4).
- A call with an invocation sends its entry to that invocation's record, through `appendForInvocation` (Design decisions, ACP path).

## Out of scope

- The `memory list` and `memory open` behavior, and the help page and help table rows for `memory` (subplan 19).
- The ACP vocabulary entries, the tool table entry, the default grants, and the ACP reply recognizer use of `isMemoryCommandLine` (subplan 20).
- Any change to the parser (subplan 17), the validator (subplan 5), or the runner (subplan 7).

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes at this subplan's commit, with the parity test and the registry priority test in it.
2. Reading check: open `src/commands/memory.ts` and confirm that the run path calls `parseMemoryCommand`, then `validateMemoryArgs` before `runMemoryAction` on every run request, that the module calls no `initMemoryDirectory`, and that its only imports are the five named in Implementation steps 1. A failure looks like a runner call that comes before the validator, or a directory init inside the command.
3. Concrete manual check: start the app, open a harness tab, and run `echo $JANISSARY_MEMORY` to get a store id. Then run `memory record <uuid> --title handler "createHandler registers validateQuestionArgs"`, and then `memory search <uuid> "question args"`. Expect a JSON array whose first hit has the title `handler`. Run `memory bogus` and expect the seven-line usage text, and run `memory open <uuid>` and expect the same usage text, since subplan 19 has not landed. A failure looks like an empty search for a term the record holds, a `Unknown command` reply for a `memory` line, or no usage text for a malformed line.
