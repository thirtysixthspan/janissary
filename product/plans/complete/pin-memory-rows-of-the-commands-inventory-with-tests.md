# Pin the memory rows of the commands inventory and their disabled-command behavior with tests

**Complexity: 2/10** — test-only: 0 production lines, 0 production files, 8 requirements, 13 test scenarios (p=4.10)

## Goal

Pull request 2291 adds six native `memory` rows (`memory record`, `memory search`, `memory get`, `memory update`, `memory remove`, `memory list`) and the `memory` value of the native tool group. The application-commands spec states how those rows behave, but no test in the inventory, settings policy, or Commands payload suites reads them. A later change to the rank rule that picks between the builtin `memory` row and the native rows could let a disabled `memory record` run, or drop the agent-access setting for memory rows, with every test still passing. This plan adds tests that pin the rows, their `memory` parent and native tool, how typed lines resolve, and what a disabled row or parent refuses. It changes no production code.

## Requirements

1. `listApplicationCommands` returns exactly one native row for each of the six memory commands, with kind `native`, no aliases, its own name as its only form, parent `memory`, and native tool `memory`. Spec: "have the parent `memory`, their native tool owner is `memory`".
2. Only those six rows carry the `memory` native tool.
3. The builtin `memory` row stays parentless, has no native tool, and lists all seven forms including `memory open`.
4. No row named `memory open` exists. Spec: "`memory open` is for people only and has no native row".
5. A typed line for each of the six forms, in any case and with repeated whitespace and argument text, resolves to its native row.
6. A typed `memory open <id>` resolves to the builtin `memory` row with only the `memory open` form, and a line that merely starts with a memory form word, such as `memory recorded x`, falls back to the builtin `memory` row with no form.
7. A disabled native memory row refuses only its own typed command: `memory record` refused leaves `memory search`, `memory list`, `memory open`, and the builtin `memory` row enabled. Disabling the `memory` parent refuses all six typed forms and `memory open`, while each child keeps its saved fields and reports an effective value of disabled. Spec: "Disabling one disables only that row, and refuses the typed command as well as the agent tool".
8. A memory row denied agent access stays enabled for people. The builtin `memory` row has no agent-access restriction of its own, and denying agent access to it does not deny its children. Each of the six real rows survives the Commands guards and `toPayload` with its `memory` parent and `memory` native tool intact, which is what the Commands tab reads to show the agent-access checkbox.

## Design decisions

- The proposal's `memory record` versus builtin `memory` ordering is real and is pinned as written. `rankCommandRows` in `src/shared/command-matching.ts` sorts by longest matching spelling and then by `canonicalFormMatch`. For `memory record ...` the native row and the builtin row both match 13 characters, because the builtin row lists `memory record` among its forms. The native row wins the tie because its name equals its form, while the builtin's name is `memory`. A temporary reversal of that tie-break made five of the new and existing assertions fail, so the new tests are sensitive to it. The spec states the outcome, that a typed memory line reaches its native row, but does not state the tie-break itself, so the tests assert the outcome and not the rank function.
- The proposal's "that `memory open <id>` resolves to the builtin `memory` row" is also true: only the builtin row matches `memory open`, so it resolves there with its forms narrowed to `['memory open']`. Both claims in the proposal matched the code, and no assertion was changed to fit different behavior.
- The proposal's "refuses the typed line when the `memory` parent is disabled" is asserted against the row each line resolves to: a native child line reports the child's full name, and `memory open` reports `memory`, which is the canonical-name rule in the spec's disabled-dispatch section.
- The Commands payload tests already derive their native tool list from `APPLICATION_COMMAND_NATIVE_TOOLS`, so the new `memory` value is already covered by `src/plugins/commands/domains.test.ts` and needs no hard-coded edit. What no test read was a real memory row through the guards, so one test is added there, following the existing real-`subagent`-row test.
- The agent-access checkbox itself is decided in the web Commands tab from `row.nativeTool !== undefined`. This plan pins the server side of that, that the payload carries `nativeTool: 'memory'` and the parent, and adds no web test, because the web logic is the same generic check the question and browser rows already exercise.
- No source file changes. The existing assertions for other native rows stay as they are.

## Preserved behavior

1. The native `file`, `web`, `question`, `browser`, `db`, `subagent`, `tab`, and `notify` rows keep resolving to the same rows, and no new test replaces them. Negative assertion: no existing assertion is edited or removed. Pinned by `keeps native tool and parent relationships explicit` in `src/application-commands.test.ts`.
2. The Commands guards keep accepting every declared kind, native tool, and source and rejecting values outside them. Negative assertion: the declared-domains tests are not changed. Pinned by `accepts every declared kind, native tool, and source` in `src/plugins/commands/domains.test.ts`.
3. Disabled `file`, `web`, and `ask` rows keep refusing only the lines they own. Negative assertion: the existing policy cases are not edited. Pinned by `refuses a typed web fetch through its disabled native row` in `src/native-commands/policy.test.ts`.

## Assumptions

1. The six native memory rows come from `NATIVE_ACP_COMMANDS`. `src/plugins/roles/shared.ts:32` `'memory record'` through `'memory list'`.
2. A native command's tool is derived from its name. `src/acp/native-commands.ts:29` `native.startsWith('memory ')`.
3. The builtin `memory` command declares seven forms, including `memory open`, and is not itself a native command. `src/commands/forms.ts:15` `forms: ['memory record', ... 'memory open']`.
4. The native tool group list includes `memory`. `src/shared/application-commands.ts:1` `APPLICATION_COMMAND_NATIVE_TOOLS`.
5. A child's effective availability requires its parents to be enabled, and agent access is applied only to rows that have a native tool. `src/native-commands/manager.ts:81` `isEnabled`, `manager.ts:91` `isAgentEnabled`.

## Existing functionality

1. The inventory builder and resolver. `src/application-commands.ts` `listApplicationCommands`, `resolveApplicationCommand`.
2. The rank rule that chooses between builtin and native rows. `src/shared/command-matching.ts:35` `rankCommandRows`.
3. The disabled-command check. `src/native-commands/policy.ts:20` `disabledApplicationCommand`.
4. The policy test helper that writes a real home settings file and reads a snapshot from the manager. `src/native-commands/policy.test.ts` `current`.
5. The real-row payload test to follow. `src/plugins/commands/domains.test.ts` `accepts the real parentless subagent row through the Commands guards after toPayload`.
6. The existing `question batch`, `file` and `web fetch` assertions the new ones follow. `src/application-commands.test.ts` and `src/native-commands/policy.test.ts`.

## Implementation steps

Add the tests in three existing files, with `$janissary/scripts/run.mjs check-diff` as the build command after each. In `src/application-commands.test.ts`, add the inventory, builtin-row, resolution, and fallback tests after the `file ls` test. In `src/native-commands/policy.test.ts`, add a `memory rows` suite before the `web rows` suite. In `src/plugins/commands/domains.test.ts`, add the real-memory-rows guard test before the subagent one. Confirm each assertion against the code before keeping it, and confirm by a temporary reversal of the canonical-form tie-break that the tests fail. Restore the source afterward.

## UI design

None. This plan adds no user interface.

## Tests

- Requirements 1 to 4: `gives each agent memory form its own native row under the memory parent` and `keeps the builtin memory row without a native tool and gives memory open no native row` in `src/application-commands.test.ts`.
- Requirements 5 and 6: `resolves each typed memory form to its native row and memory open to the builtin memory row` and `falls back to the memory command for words that only start with a memory form` in the same file.
- Requirement 7: `refuses a typed memory record through its disabled native row and no other memory form`, `refuses every typed memory line when the memory parent is disabled`, and `keeps the saved fields of a memory child when the memory parent is disabled` in `src/native-commands/policy.test.ts`.
- Requirement 8: `keeps a memory row enabled for people while denying it to agents` and `gives the builtin memory row no agent-access restriction of its own` in `src/native-commands/policy.test.ts`, and `accepts every real native memory row through the Commands guards after toPayload` in `src/plugins/commands/domains.test.ts`.

## Out of scope

- Any production change, including to the rank rule.
- A web Commands tab test for memory rows.
- Specs, help pages, and the user and developer documentation, because behavior does not change.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, as a manual check, temporarily reverse the `canonicalFormMatch` result in `src/shared/command-matching.ts`, run `npx vitest run --project server src/application-commands.test.ts src/native-commands/policy.test.ts`, and confirm the memory tests fail, which shows they guard the tie-break between the builtin and native rows. Restore the file with `git checkout src/shared/command-matching.ts` and confirm `git status` lists only the three test files and the plan.
