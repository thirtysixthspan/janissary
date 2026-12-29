# Give `roles list` its own ACP tool so agents can run it

**Complexity: 5/10** — ~75 added lines, 3 files edited, 8 requirements, 14 test scenarios (p=5.70)

## Goal

A role that grants `roles list` cannot run it. The ACP command classifier has no case for the command and falls through to `question`, so the agent is shown the question primer, and the reply that contains `roles list` is rejected as a mistake. The built-in `planning` and `research` roles grant only `roles list`, so today they have no working command at all. This change gives the command its own tool owner and makes a missing owner a compile error, so the next command added to the vocabulary cannot fail the same way.

## Requirements

1. An agent whose role grants `roles list` can run it: a reply holding `roles list` in a `janissary` block is extracted as one command. ("add a caller-side `roles` entry before the database fall-through, with a short primer and an `isCommandLine` that accepts `roles list`")
2. The command runs on the caller's side through the ordinary command dispatcher, and the agent receives the roles JSON as the command's output. ("none dispatches `roles list` through `dispatchNativeLine`, so add one of those too")
3. A role that grants `roles list` and no question command is given a roles primer and no question primer. ("`roles list` is classified as a question command")
4. A `roles list` line with extra words is still extracted and answered with `Usage: roles list`, as the other caller-side tools do for a malformed line. (`product/specs/roles.md`: "Anything after `roles list` is answered `Usage: roles list`")
5. A bare `roles` line, and a near miss such as `roles listing`, is owned by no tool. (`src/plugins/roles/shared.ts` publishes only `roles list`)
6. Every command in the native vocabulary, when granted, is extracted from a reply. ("a case that loops over all of `NATIVE_ACP_COMMANDS` and expects `toolExtractor` to return a batch for each one")
7. A command added to the native vocabulary without a tool owner fails to compile. ("so a command added to `NATIVE_ACP_COMMANDS` … without an owner fails to compile")
8. The `roles list` row in the command inventory names `roles` as its native tool, and the Commands tab accepts that value. ("Add `roles` to `APPLICATION_COMMAND_NATIVE_TOOLS`")

## Design decisions

- `roles` goes after `tts` and before `subagent` in both the native tool list and the tool table. That is where `roles list` sits in the vocabulary, and it leaves the spec's statements about the order of the subagent, tab, notify, memory, and database entries true.
- The prefix chain in `nativeCommandTool` becomes a lookup in a record keyed by the vocabulary union, declared with `satisfies`. `nativeCommandName` returns that union in place of `string`, so the lookup needs no cast.
- The roles entry uses `nativeCommandTool(line) === 'roles'` for both of its predicates. `roles list` takes no arguments, so a separate regular expression would only repeat the name matcher.
- The primer lives in its own file beside the command, like `src/commands/tab-primer.ts`, because `src/commands/roles.ts` imports manager code and the table must load none (see Assumption 2).
- The private file-command predicate list moves out of `src/acp/tool-table.ts`, because the new entry would push that file past the line limit (see Assumption 3).
- The remote protocol version stays the same (see Assumption 4).

## Preserved behavior

1. Every other native command keeps its current tool owner. A `db sqlite`, `browser`, `question`, `file`, `web`, `tts`, `subagent`, `tab`, `notify`, or `memory` command must never change owner. Pinned by `assigns %s to %s, including trailing arguments` in `src/acp/native-commands.test.ts`.
2. The database entry stays last in the table and is the only entry that matches an unrecognized command. No entry may be placed after it. Pinned by `keeps the database entry last when it is included` in `src/acp/tool-table.test.ts`.
3. An agent run still refuses every file command except a granted `file read`. Moving the predicate list must not let one through. Pinned by `recognizes %s as a file reply and refuses it in an agent run` in `src/acp/tool-table.test.ts`.
4. A typed `roles list` still prints the JSON to the transcript, and a typed bare `roles` still belongs to the roles plugin. Pinned by `takes only roles list for the built-in and leaves bare roles to the plugin claim` in `src/commands/roles.test.ts`.

## Assumptions

1. The dispatcher already runs `roles list` correctly once a command reaches it: `src/commands/roles.ts:58`, `match: (input) => /^roles\s+list\b/i.test(input)`, with output captured through `appendCommandOutput`.
2. The tool table must load no managers: `src/acp/tool-table.ts:30`, "The table is plain data: it loads no managers, so both hosts can import it."
3. The line limit is 200 code lines, and `src/acp/tool-table.ts` has 196: `eslint.config.mjs:63`, `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`.
4. The change adds no frame, field, or remote operation, which is what the protocol version covers: `src/remote/protocol.ts:7`, "It covers what the frames *carry*". A remote host running an older build keeps rejecting `roles list` until it is updated, which is what it does now.
5. The Commands tab builds its accepted set from the shared list, so it needs no change: `src/plugins/commands/shared.ts:48`, `new Set(APPLICATION_COMMAND_NATIVE_TOOLS)`.

## Existing functionality

1. Caller-side tool entry to copy: `src/acp/tool-table.ts`, the entry with `owner: 'notify'`.
2. Primer module to copy: `src/commands/tab-primer.ts:4`, `TAB_PRIMER`, built with `commandExample` from `src/acp/command/example.ts:1`.
3. Command-name matching with case and whitespace folding: `src/acp/native-commands.ts:14`, `nativeCommandName`.
4. A family predicate in its own file: `src/web/command-line.ts`, `isWebCommandLine`.

## Implementation steps

1. **File predicate extraction.** Move `WORKSPACE_FILE_PREDICATES` and `workspaceFileCommand` from `src/acp/tool-table.ts` into a new `src/acp/file-command-line.ts` that exports `isFileCommandLine`, and import it back into the table for the file entry and the agent gate. No behavior changes. Build: `$janissary/scripts/run.mjs check-diff`.
2. **The roles tool.** Add `'roles'` after `'tts'` in `APPLICATION_COMMAND_NATIVE_TOOLS` in `src/shared/application-commands.ts`. In `src/acp/native-commands.ts`, derive the vocabulary union from `NATIVE_ACP_COMMANDS`, narrow `nativeCommandName` to it, and replace the prefix chain with the exhaustive record, with `roles list` mapped to `roles`. Add `ROLES_PRIMER` in a new `src/commands/roles-primer.ts`, stating the one-line form, what the JSON holds, and one fenced example. Add the caller-side `roles` entry to `createAcpToolTable` between `tts` and `subagent`. Update the specs named below. Build: `$janissary/scripts/run.mjs check-diff`.

An agent exchange after the change:

````
agent:  ```janissary
        roles list
        ```
host:   Output of `roles list`:
        { "roles": [ { "name": "planning", … } ] }
````

Specs: `product/specs/acp.md` lists the tool order and describes each caller-side owner, so it gains the roles owner, and `tts`, which that list already lacks. `product/specs/application-commands.md` describes the native rows, so it gains the `roles list` row.

## Tests

- `src/acp/native-commands.test.ts`: `roles list`, in lower and mixed case, belongs to `roles`; bare `roles` and `roles listing` have no name and no tool.
- `src/acp/tool-table.test.ts`: with every command granted, each vocabulary entry is extracted as a batch; with only itself granted, each is too. A `roles list` grant builds one caller-side tool whose primer is the roles primer; a line with extra words is extracted; bare `roles` and `roles listing` are mistakes; the gate runs a granted `roles list` on the caller side and refuses an ungranted or disabled one. The two whole-table expectations (primer order and `runsOn` list) gain the new entry.
- `src/commands/roles-primer.test.ts`: the primer shows the fenced `roles list` example.
- `src/acp/run-prompt.test.ts`: through the real loop, a role that grants only `roles list` replies with the command, the command reaches the dispatcher, and its output comes back as the next prompt.
- `src/command/manager.test.ts`: `dispatchNativeLine` with `roles list` answers the JSON for the project's roles file, and with extra words answers the usage line.
- `src/application-commands.test.ts`: the `roles list` row has the native tool `roles`.

The extraction, loop, and row tests must be shown to fail without the fix.

## Out of scope

- The separate refusal lists in the agent gate and `runGrantedAgentCommand`, which have their own backlog entry.
- Making `roles list` available to agents hosted by a remote build older than this change.
- Changing which default roles grant `roles list`.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- Run the real `createAcpToolTable` and `toolExtractor` against the whole vocabulary outside the test runner, before and after the change: before, `roles list` is the one command that comes back as a mistake; after, none does.
